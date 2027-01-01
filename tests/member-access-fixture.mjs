import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import {
  manageMembers,
  memberIssuer as origin,
} from "../src/lib/member-access.ts";
const owner = {
  id: "fictional-owner",
  email: "owner@example.test",
  name: "Owner",
  role: 50,
};
const a = {
  id: "fictional-member-a",
  email: "a@example.test",
  name: "Member A",
  role: 10,
};
const b = {
  id: "fictional-member-b",
  email: "b@example.test",
  name: "Member B",
  role: 10,
};
const pins = { showcase: "a".repeat(40), guestbook: "b".repeat(40) };
const workspace = "fictional-space";
const ctx = (user, input, read = false, headers = {}) => ({
  user,
  input,
  request: new Request(
    origin +
      "/_emdash/api/plugins/composer-members/" +
      (read ? "read" : "write"),
    {
      method: read ? "GET" : "POST",
      headers: { Origin: origin, "X-EmDash-Request": "1", ...headers },
    },
  ),
});
function fixture(revisions = pins) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  for (const migration of [
    "0003_stacks.sql",
    "0004_stack_publications.sql",
    "0005_stack_publications_backfill.sql",
    "0006_stack_resources.sql",
    "0008_workspace_access.sql",
    "0010_member_app_grants.sql",
    "0028_media_studio_grants.sql",
  ])
    sqlite.exec(
      readFileSync(
        new URL("../migrations/" + migration, import.meta.url),
        "utf8",
      ),
    );
  sqlite.exec(
    "CREATE TABLE users(id TEXT PRIMARY KEY,role INTEGER,disabled INTEGER DEFAULT 0,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)",
  );
  for (const account of [owner, a, b])
    sqlite
      .prepare("INSERT INTO users(id,role) VALUES(?,?)")
      .run(account.id, account.role);
  let before;
  const statement = (sql, args = []) => ({
    sql,
    args,
    bind(...next) {
      return statement(sql, next);
    },
    async first() {
      await before?.(sql, args);
      return sqlite.prepare(sql).get(...args) ?? null;
    },
    async all() {
      await before?.(sql, args);
      return { results: sqlite.prepare(sql).all(...args) };
    },
    async run() {
      await before?.(sql, args);
      return sqlite.prepare(sql).run(...args);
    },
  });
  const db = {
    prepare: statement,
    async batch(statements) {
      for (const s of statements) await before?.(s.sql, s.args);
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((s) => ({
          results: sqlite.prepare(s.sql).all(...s.args),
        }));
        sqlite.exec("COMMIT");
        return results;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
  sqlite
    .prepare("INSERT INTO creator_workspaces(id,name) VALUES(?,?)")
    .run(workspace, "Fictional members");
  sqlite
    .prepare(
      "INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,'owner')",
    )
    .run(workspace, owner.id);
  const runtime = {
    PUBLIC_ORIGIN: origin,
    DB: db,
    COMPOSER_PROFILE_BRIDGE_TOKEN: "fictional-profile-token",
    GUESTBOOK_MEMBER_TOKEN: "fictional-guestbook-token",
    RESOURCE_ACCOUNT_ID: "fictional-account",
    RESOURCE_ENVIRONMENT: "fictional",
  };
  const f = {
    sqlite,
    db,
    runtime,
    before(fn) {
      before = fn;
    },
    call: (user, input, read = false, headers) =>
      manageMembers(ctx(user, input, read, headers), runtime, revisions),
    revision: () =>
      sqlite
        .prepare(
          "SELECT access_revision AS n FROM creator_workspaces WHERE id=?",
        )
        .get(workspace).n,
    close: () => sqlite.close(),
  };
  f.add = (user) =>
    sqlite
      .prepare(
        "INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,'viewer')",
      )
      .run(workspace, user.id);
  f.grant = (user, app, resource, capability) =>
    f.call(owner, {
      action: "grant",
      workspace,
      expectedRevision: f.revision(),
      member: user.id,
      app,
      resource,
      capability,
    });
  f.revoke = async (user, app, resource, capability) => {
    const g = sqlite
      .prepare(
        "SELECT revision FROM creator_app_grants WHERE user_id=? AND app=? AND resource_id=? AND action=?",
      )
      .get(user.id, app, resource, capability);
    return f.call(owner, {
      action: "revoke",
      workspace,
      expectedRevision: f.revision(),
      member: user.id,
      app,
      resource,
      capability,
      expectedGrantRevision: g.revision,
    });
  };
  return f;
}
export { fixture, owner, a, b, pins, workspace, ctx };
