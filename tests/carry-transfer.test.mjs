import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { carryTransfer } from "../src/lib/carry-transfer.ts";
import { carryFile } from "../src/lib/carry-file.ts";
const origin = "https://composer.loftwah.com";
const workspace = "fictional";
const file = (revision = 1, slot = "f".repeat(32), size = 42) =>
  JSON.stringify({
    version: 2,
    synthetic: true,
    format: "yaml-json-subset",
    cipher: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iterations: 600000,
    slot,
    revision,
    salt: Buffer.alloc(16).toString("base64"),
    iv: Buffer.alloc(12).toString("base64"),
    ciphertext: Buffer.alloc(size).toString("base64"),
  });
function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec(`CREATE TABLE users(id,role,disabled);
 CREATE TABLE creator_workspaces(id,access_revision);
 CREATE TABLE creator_members(workspace_id,user_id,role,PRIMARY KEY(workspace_id,user_id));
 INSERT INTO users VALUES ('a',50,0),('b',50,0);
 INSERT INTO creator_workspaces VALUES('fictional',1),('elsewhere',1);
 INSERT INTO creator_members VALUES ('fictional','a','owner'),('fictional','b','owner'),('elsewhere','a','owner');`);
  sql.exec(
    readFileSync(
      new URL("../migrations/0073_carry_transfers.sql", import.meta.url),
      "utf8",
    ),
  );
  const DB = {
    prepare(query) {
      const st = sql.prepare(query);
      return {
        bind(...args) {
          return {
            first: async () => st.get(...args) ?? null,
            run: async () => {
              DB.before?.();
              return { meta: st.run(...args) };
            },
          };
        },
      };
    },
  };
  const call = (action = "inspect", params = {}, over = {}) =>
    carryTransfer(
      {
        user: { id: over.id ?? "a", role: over.role ?? 50 },
        input: { workspace, access: 1, action, ...params },
        request: new Request(over.host ?? origin, {
          method: "POST",
          headers: {
            origin,
            "Content-Type": "application/json",
            "X-EmDash-Request": "1",
            ...over.headers,
          },
        }),
      },
      { DB, PUBLIC_ORIGIN: origin },
    );
  return { sql, call, DB };
}
const view = (v) => ({ scope: v.scope, expected: v.version });
test("only the canonical synthetic v2 wire format is eligible", () => {
  assert(carryFile(file(1, undefined, 100000)));
  const raw = file();
  for (const bad of [
    file(0),
    file(2147483648),
    file(1, "wrong"),
    file(1, undefined, 16),
    file(1, undefined, 100001),
    raw + "\n",
    raw.replace("{", '{"version":2,'),
    raw.replace("true", "false"),
    raw.replace(/"salt":"./, '"salt":"!'),
    raw.replace("}", ',"note":"not encrypted"}'),
  ])
    assert.equal(carryFile(bad), null);
});
test("two readers, one winner, interrupted response, retired file and fresh start", async (t) => {
  const { call } = fixture(t);
  const start = await call();
  const save = (v, raw) => call("save", { ...view(v), file: raw });
  const first = await save(start, file());
  assert.equal(first.info.revision, 1);
  assert.equal((await save(start, file())).code, "changed");
  assert.equal((await save(first, file(3))).ok, false);
  assert.equal((await save(first, file(2, "e".repeat(32)))).ok, false);
  const results = await Promise.all([
    save(first, file(2)),
    save(first, file(2, undefined, 43)),
  ]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  const head = await call();
  assert(!("file" in head));
  assert.equal((await call("download", view(first))).ok, false);
  assert.equal(
    (await call("download", view(head))).file,
    results[0].ok ? file(2) : file(2, undefined, 43),
  );
  assert.equal((await call("reset", view(head))).ok, false);
  const empty = await call("reset", { ...view(head), confirm: true });
  assert.equal(empty.info, null);
  assert.equal((await save(empty, file())).ok, false);
  assert.equal((await save(empty, file(1, "a".repeat(32)))).ok, true);
});
test("session changes, alternative origins, revoked access, bearer requests and invalid plaintext fail closed", async (t) => {
  const { call, sql } = fixture(t);
  const start = await call();
  const input = { ...view(start), file: file() };
  for (const over of [
    { id: "b" },
    { role: 40 },
    { host: "https://preview.example.test" },
    { headers: { Authorization: "Bearer fictional" } },
    { headers: { origin: "https://other.example.test" } },
    { headers: { "X-EmDash-Request": "0" } },
  ])
    assert.equal((await call("save", input, over)).ok, false);
  for (const edit of [
    { workspace: "elsewhere" },
    { access: 2 },
    { text: "unwrapped" },
    { file: "not an envelope" },
  ])
    assert.equal((await call("save", { ...input, ...edit })).ok, false);
  assert.equal(
    sql.prepare("SELECT count(*) AS n FROM composer_carry_transfers").get().n,
    0,
  );
  const saved = await call("save", input);
  assert.equal((await call("download", view(saved), { id: "b" })).ok, false);
  assert.equal((await call("inspect", { workspace: "elsewhere" })).info, null);
  sql.exec("UPDATE creator_members SET role='viewer'");
  assert.equal((await call("download", view(saved))).ok, false);
});
test("membership and account checks hold inside insert, replacement and reset", async (t) => {
  for (const action of ["insert", "save", "reset"]) {
    const { DB, sql, call } = fixture(t);
    const first = await call();
    const current =
      action === "insert"
        ? first
        : await call("save", { ...view(first), file: file() });
    DB.before = () => sql.exec("UPDATE users SET disabled=1");
    const result = await call(action === "reset" ? "reset" : "save", {
      ...view(current),
      ...(action === "reset"
        ? { confirm: true }
        : { file: file(action === "insert" ? 1 : 2) }),
    });
    assert.equal(result.ok, false);
    assert.equal(
      sql.prepare("SELECT file FROM composer_carry_transfers").get()?.file,
      action === "insert" ? undefined : file(),
    );
  }
});
