import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { boardDesk, publicBoard } from "../src/lib/top-nine-store.ts";
import {
  projectBoard,
  publicationBoard,
} from "../src/lib/top-nine-publication.ts";
import { readerHtml, readerSvg } from "../src/lib/top-nine-reader.ts";

const board = {
  title: "Nine & one",
  items: Array.from({ length: 9 }, (_, i) => "Track " + (i + 1)),
  skin: 1,
  ranked: true,
  pages: Array(9).fill(null),
};
const origin = "https://composer.example.org";
async function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE users(id TEXT PRIMARY KEY,role INTEGER,disabled INTEGER);
 CREATE TABLE creator_workspaces(id TEXT PRIMARY KEY,name TEXT);
 CREATE TABLE creator_members(workspace_id TEXT,user_id TEXT,role TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(workspace_id,user_id));
 CREATE TABLE creator_platform_profiles(workspace_id TEXT);
 INSERT INTO users VALUES('a',50,0),('b',50,0);
 INSERT INTO creator_workspaces VALUES('studio','One'),('second','Two'),('client','Managed');
 INSERT INTO creator_members(workspace_id,user_id,role) VALUES('studio','a','owner'),('studio','b','owner'),('second','a','owner'),('client','a','owner');
 INSERT INTO creator_platform_profiles VALUES('client');`);
  sql.exec(
    readFileSync(
      new URL("../migrations/0066_top_nine_publications.sql", import.meta.url),
      "utf8",
    ),
  );
  const db = {
    prepare(query) {
      const statement = sql.prepare(query);
      return {
        bind(...values) {
          return {
            first: async () => statement.get(...values) ?? null,
            all: async () => ({ results: statement.all(...values) }),
            run: async () => {
              db.before?.();
              return statement.run(...values);
            },
          };
        },
      };
    },
  };
  const runtime = { PUBLIC_ORIGIN: origin, DB: db };
  const call = (input, options = {}) =>
    boardDesk(
      {
        user: { id: options.id ?? "a", role: 50 },
        request: new Request(
          origin +
            "/admin" +
            (options.query ?? (input ? "" : "?workspace=studio")),
          {
            method: input ? "POST" : "GET",
            headers: {
              Origin: origin,
              "X-EmDash-Request": "1",
              "Content-Type": "application/json",
              ...options.headers,
            },
          },
        ),
        input,
      },
      runtime,
    );
  const { review } = await call();
  const base = {
    workspace: "studio",
    actor: "a",
    review,
    expected: 0,
    confirm: true,
  };
  const publish = { ...base, action: "publish", board };
  const read = (path) => publicBoard(db, ...path.split("/").slice(-2));
  return { sql, db, call, publish, base, read, runtime };
}

test("The reviewed projection drops creator data, query URLs and local images, rejecting extra fields", () => {
  const result = projectBoard({
    ...board,
    byline: "@local",
    profile: "https://example.org",
    pages: [
      "https://example.org/?key=private",
      "https://127.0.0.1",
      "https://example.org/a#b",
      "https://example.org/user%40mail",
    ],
    approvedCovers: [{}],
  });
  assert.deepEqual(result.data, board);
  for (const extra of [
    { byline: "@hidden" },
    { title: "<strong>" },
    { title: "@handle" },
    { title: "https://example.org" },
    { title: "bad\u202e" },
    { skin: 3 },
    { items: ["One"] },
    { pages: Array(9).fill("https://example.org/?private") },
  ])
    assert.equal(
      publicationBoard.safeParse({ ...board, ...extra }).success,
      false,
    );
  assert.match(readerHtml(board, "https://example.org", 1), /Nine &amp; one/);
  assert.match(readerSvg(board), /Nine &amp; one/);
});
test("Only the same signed-in owner with the correct reviewed selection can write", async (t) => {
  const { call, publish, runtime } = await fixture(t);
  assert.deepEqual(
    (await call(undefined, { query: "" })).workspaces.map((w) => w.id),
    ["studio", "second"],
  );
  for (const extra of [
    { workspace: "second" },
    { workspace: "client" },
    { actor: "b" },
    { confirm: false },
    { review: "0".repeat(64) },
    { draft: "hidden" },
  ])
    await assert.rejects(call({ ...publish, ...extra }));
  for (const headers of [
    { Authorization: "Bearer invalid" },
    { Origin: "https://elsewhere.example.org" },
    { "X-EmDash-Request": "0" },
    { "Content-Type": "text/plain" },
  ])
    await assert.rejects(call(publish, { headers }), { status: 403 });
  await assert.rejects(call(publish, { id: "b" }), { status: 403 });
  assert.equal((await call()).slot.revision, 0);
  await call(publish);
  assert.equal((await call(undefined, { id: "b" })).slot.state, "empty");
  runtime.USAGE_LIMIT = {
    limit: async ({ key }) => ({
      success: key.startsWith("top-nine-withdraw:"),
    }),
  };
  await assert.rejects(call(publish), { status: 429 });
});
test("Lost acknowledgement recovers the same link, stale edits cannot revive a withdrawn board", async (t) => {
  const { call, publish, base, read, sql } = await fixture(t);
  const { slot: first } = await call(publish);
  assert.deepEqual((await call(publish)).slot, first);
  assert.deepEqual(await read(first.publicPath), board);
  const replacement = {
    ...publish,
    expected: 1,
    board: { ...board, title: "Second" },
  };
  const { slot: second } = await call(replacement);
  assert.equal(await read(first.publicPath), null);
  assert.deepEqual(second.previous, board);
  await assert.rejects(call({ ...base, expected: 1, action: "unlist" }), {
    status: 409,
  });
  const unlist = { ...base, expected: 2, action: "unlist" };
  await call(unlist);
  await call(unlist);
  assert.equal(await read(second.publicPath), null);
  await assert.rejects(call(replacement), { status: 409 });
  const { slot: third } = await call({ ...publish, expected: 3 });
  assert.notEqual(third.publicPath, first.publicPath);
  sql.exec("UPDATE creator_top_nine SET previous_json='{'");
  assert.equal((await call()).slot.unreadable, true);
  const del = { ...base, expected: 4, action: "delete" };
  await call(del);
  await call(del);
  assert.equal(await read(third.publicPath), null);
  assert.deepEqual(
    Object.values(
      sql
        .prepare(
          "SELECT public_key,board_json,previous_json,revision FROM creator_top_nine",
        )
        .get(),
    ),
    [null, null, null, 5],
  );
});
test("A membership change between review and SQL execution closes reads and denies the write", async (t) => {
  const { call, publish, sql, db, read } = await fixture(t);
  const { slot: first } = await call(publish);
  db.before = () =>
    sql.exec("UPDATE creator_members SET role='viewer' WHERE user_id='a'");
  await assert.rejects(call({ ...publish, expected: 1 }), { status: 409 });
  assert.equal(
    sql.prepare("SELECT revision FROM creator_top_nine").get().revision,
    1,
  );
  assert.equal(await read(first.publicPath), null);
  sql.exec(
    "UPDATE creator_members SET role='owner'; UPDATE users SET disabled=1 WHERE id='a'",
  );
  assert.equal(await read(first.publicPath), null);
  sql.exec(
    "UPDATE users SET disabled=0; DELETE FROM creator_members WHERE user_id='a'; INSERT INTO creator_members VALUES ('studio','a','owner','2099-01-01')",
  );
  assert.equal(await read(first.publicPath), null);
  await assert.rejects(call(publish), { status: 403 });
});
