import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { sqliteD1, migration } from "./helpers/stacks-sqlite.mjs";
import {
  questionsDesk,
  questionsApi,
  standalone,
  purgeQuestions,
} from "../src/lib/questions-store.ts";
import { currentTexts } from "../src/lib/featured-text.ts";
import { defaults, remix } from "../src/miniapps/questions/public/model.mjs";

const origin = "https://composer.loftwah.com";
const open = {
  action: "settings",
  config: defaults,
  visible: true,
  accepting: true,
};
const ask = {
  action: "ask",
  text: "Which timber did you choose?",
  alias: "",
  consent: true,
  revision: 1,
  token: "a".repeat(64),
};
const schema =
  `PRAGMA foreign_keys=ON;
 CREATE TABLE users(id TEXT PRIMARY KEY,role INTEGER,disabled INTEGER);
 CREATE TABLE creator_workspaces(id TEXT PRIMARY KEY,name TEXT);
 CREATE TABLE creator_members(workspace_id TEXT,user_id TEXT,role TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(workspace_id,user_id));
 CREATE TABLE creator_platform_profiles(workspace_id TEXT);
 INSERT INTO users VALUES('a',50,0),('b',50,0);
 INSERT INTO creator_workspaces VALUES('studio','One'),('second','Two'),('client','Managed');
 INSERT INTO creator_members(workspace_id,user_id,role) VALUES('studio','a','owner'),('studio','b','owner'),('second','a','owner'),('client','a','owner');
 INSERT INTO creator_platform_profiles VALUES('client');` +
  migration("0068_questions.sql");
function fixture(t) {
  let hook;
  const DB = sqliteD1({ schema, interleave: (sql) => hook?.(sql) });
  t.after(DB.cleanup);
  const runtime = {
    DB,
    PUBLIC_ORIGIN: origin,
    USAGE_LIMIT: { limit: async () => ({ success: true }) },
  };
  const owner = (input, id = "a", workspace = "studio", headers = {}) =>
    questionsDesk(
      {
        user: { id, role: 50 },
        input,
        request: new Request(
          origin + "/admin" + (input ? "" : "?workspace=" + workspace),
          {
            method: input ? "POST" : "GET",
            headers: {
              Origin: origin,
              "Content-Type": "application/json",
              "X-EmDash-Request": "1",
              ...headers,
            },
          },
        ),
      },
      runtime,
    );
  const change = ({ actor, workspace, review, room }, command) => ({
    actor,
    workspace,
    review,
    expected: room.revision,
    command,
    confirm: true,
  });
  const post = (state, command) => owner(change(state, command));
  const send = (key, data, headers = {}) =>
    questionsApi(
      new Request(origin + "/api/questions/" + key, {
        method: data ? "POST" : "GET",
        body: JSON.stringify(data),
        headers: {
          Origin: standalone,
          "Content-Type": "application/json",
          ...headers,
        },
      }),
      runtime,
      key,
    );
  return { DB, owner, change, post, send, runtime, before: (f) => (hook = f) };
}
test("Questions standalone pin covers every served file, manifest and licence", () => {
  const dir = new URL("../src/miniapps/questions/", import.meta.url);
  const { source, sha256 } = JSON.parse(
    readFileSync(new URL("source.json", dir)),
  );
  assert.equal(source, "0008a4f872b9848d3f32f64c97a730c4782c6e30");
  for (const target of [
    "app.manifest.json",
    "LICENSE",
    "public/index.html",
    "public/model.mjs",
    "public/questions.mjs",
    "public/style.css",
    "public/mark.svg",
  ])
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL(target, dir)))
        .digest("hex"),
      sha256[target],
    );
});
test("only the eligible actor in the reviewed workspace can write, including at commit", async (t) => {
  const { owner, change, post, DB, send, before } = fixture(t);
  const initial = await owner();
  assert.equal(initial.key, null);
  await assert.rejects(owner(undefined, "a", "client"), { status: 403 });
  const data = change(initial, open);
  await assert.rejects(owner(data, "b"), { status: 403 });
  await assert.rejects(owner({ ...data, workspace: "second" }), {
    status: 403,
  });
  for (const headers of [
    { Authorization: "Bearer fake" },
    { Origin: standalone },
    { "X-EmDash-Request": "0" },
  ])
    await assert.rejects(owner(data, "a", "studio", headers), { status: 403 });
  const saved = await owner(data);
  assert.equal((await owner(undefined, "b")).key, null);
  await assert.rejects(owner(data), { status: 409 });
  DB.migrate(
    "UPDATE creator_members SET created_at='changed' WHERE user_id='a'",
  );
  await assert.rejects(post(saved, open), { status: 403 });
  before((sql) => {
    if (sql.startsWith("UPDATE creator_questions"))
      DB.migrate("UPDATE users SET disabled=1 WHERE id='a'");
  });
  assert.equal((await send(saved.key, ask)).status, 409);
  assert.equal((await send(saved.key)).status, 404);
  await assert.rejects(owner(), { status: 403 });
});
test("disabled intake, denied origins, caps, stale terms and private queue", async (t) => {
  const { owner, post, send, runtime } = fixture(t);
  const hidden = await post(await owner(), {
    ...open,
    visible: false,
    accepting: false,
  });
  assert.equal((await send(hidden.key)).status, 404);
  assert.equal((await send(hidden.key, ask)).status, 404);
  const { key } = await post(hidden, open);
  assert.equal(
    (await send(key, ask, { Origin: "https://elsewhere.example" })).status,
    403,
  );
  assert.equal((await send(key, ask)).status, 409);
  assert.equal((await send(key, { ...ask, consent: false })).status, 400);
  assert.equal(
    (await send(key, { ...ask, text: "x".repeat(4100) })).status,
    413,
  );
  const next = { ...ask, revision: 2 };
  for (let i = 0; i < 2; i++)
    assert.deepEqual(await (await send(key, next)).json(), { ok: true });
  const queue = await owner();
  assert.equal(queue.room.items.length, 1);
  assert.ok(!("proof" in queue.room.items[0]));
  const { id, revision } = queue.room.items[0];
  await post(queue, { action: "decline", id, revision });
  assert.deepEqual((await owner()).room.items, []);
  runtime.USAGE_LIMIT.limit = async () => ({ success: false });
  assert.equal((await send(key, next)).status, 429);
  delete runtime.USAGE_LIMIT;
  assert.equal((await send(key)).status, 503);
});
test("room, owner review, public version, independent placement, withdrawal and removal", async (t) => {
  const { owner, post, send } = fixture(t);
  const { key } = await post(await owner(), open);
  const read = async () => {
    const res = await send(key);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), standalone);
    assert.match(res.headers.get("cache-control"), /no-store/);
    return res.json();
  };
  const connected = async () =>
    currentTexts(
      new URLSearchParams({ room: key }),
      origin,
      async (path, init) => {
        assert.equal(path, "/api/questions/" + key);
        assert.equal(init.credentials, "omit");
        return send(key);
      },
    );
  await send(key, ask);
  const act = async (action, extra = {}) => {
    const state = await owner();
    const { id, revision } = state.room.items[0];
    return post(state, { action, id, revision, ...extra });
  };
  await assert.rejects(act("publish"));
  await act("approve");
  await act("answer", { answer: "Maple from a nearby mill." });
  assert.deepEqual((await read()).items, []);
  await act("publish");
  assert.deepEqual((await connected()).items, []);
  await act("feature");
  const [item] = (await connected()).items;
  assert.equal(item.description, "Maple from a nearby mill.");
  assert.equal(
    item.path,
    new URL((await read()).items[0].url).pathname +
      new URL((await read()).items[0].url).search,
  );
  await act("withdraw");
  assert.deepEqual((await connected()).items, []);
  await act("publish");
  const report = {
    action: "report",
    id: item.id,
    revision: item.revision,
    reason: "other",
  };
  assert.equal((await send(key, report)).status, 404);
  assert.equal(
    (await send(key, { ...report, revision: (await read()).items[0].revision }))
      .status,
    200,
  );
  assert.deepEqual((await read()).items, []);
  const queue = await owner();
  assert.equal(queue.room.items[0].stage, "reported");
  const config = remix({
    schema: "questions.remix/v1",
    config: queue.room.config,
  });
  assert.equal(JSON.stringify(config).includes("Maple"), false);
  await post(queue, { ...open, config, visible: false, accepting: false });
  assert.equal(
    (await send(key, { action: "remove", token: ask.token })).status,
    200,
  );
  assert.deepEqual((await owner()).room.items, []);
});
test("expiry removes private records after 30 days and skips unreadable rooms", async (t) => {
  const { DB, owner, send, post } = fixture(t);
  const { key } = await post(await owner(), open);
  await send(key, ask);
  DB.migrate(
    "INSERT INTO creator_questions VALUES('studio','b','broken',1,'{}',1)",
  );
  await purgeQuestions(DB, Date.now() + 31 * 86400000);
  assert.deepEqual((await owner()).room.items, []);
  assert.equal(
    (
      await DB.prepare(
        "SELECT state FROM creator_questions WHERE user_id='b'",
      ).first()
    ).state,
    "{}",
  );
});
test("second provider rechecks live Guestbook collection, ID, source, visibility and synthetic flag", async () => {
  const resource = "2056b6dd-bd53-4fe0-afeb-d2985cd417c4",
    collection = "/guestbook/r/" + resource + "/c/1/",
    id = "note-fiction";
  const selection = new URLSearchParams({ note: id });
  const read = (patch) =>
    currentTexts(selection, origin, async (path) => {
      if (path === "/leave-a-message")
        return Response.json({ ok: true, collection, resource });
      assert.equal(path, collection + "api/items/" + id);
      return Response.json({
        contract: 1,
        id,
        provider: "guestbook",
        resource,
        visibility: "public",
        title: "Hello",
        description: "Fictional visitor",
        revision: 2,
        url: origin + collection + "item/" + id,
        synthetic: false,
        ...patch,
      });
    });
  assert.equal((await read()).items[0].revision, 2);
  for (const patch of [
    { id: "note-another" },
    { url: "https://other.example" },
    { resource: "other" },
    { synthetic: true },
    { visibility: "private" },
    { contract: 2 },
  ])
    assert.deepEqual((await read(patch)).items, []);
  selection.append("room", crypto.randomUUID());
  await assert.rejects(read());
});
