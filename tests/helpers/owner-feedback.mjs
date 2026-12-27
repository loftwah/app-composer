import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { feedbackMutation } from "../../src/lib/owner-feedback-contract.ts";
import { saveOwnerFeedback } from "../../src/lib/owner-feedback.ts";

export function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec(
    readFileSync(
      new URL("../../migrations/0050_owner_feedback.sql", import.meta.url),
      "utf8",
    ),
  );
  sql.exec(
    readFileSync(
      new URL(
        "../../migrations/0052_inbox_weekly_reviews.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  sql.exec(
    readFileSync(
      new URL(
        "../../migrations/0053_inbox_review_schedule.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  sql.exec(
    "CREATE TABLE users (id TEXT PRIMARY KEY, role INTEGER NOT NULL, disabled INTEGER NOT NULL)",
  );
  sql.exec(
    "CREATE TABLE _emdash_api_tokens (id TEXT, user_id TEXT, token_hash TEXT, name TEXT, scopes TEXT, expires_at TEXT)",
  );
  const db = {
    async batch(statements) {
      sql.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((statement) => ({
          results: statement.execute(),
        }));
        sql.exec("COMMIT");
        return results;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
    prepare(query) {
      const statement = sql.prepare(query);
      return {
        bind(...values) {
          return {
            execute: () => statement.all(...values),
            run: async () => statement.run(...values),
            first: async () => statement.get(...values),
            all: async () => ({ results: statement.all(...values) }),
          };
        },
      };
    },
  };
  const target = {
    type: "film",
    id: "keep-a-copy",
    startMs: 12900,
    endMs: 17900,
    revision: "a".repeat(64),
  };
  const context = {
    build: "b".repeat(40),
    url: "https://composer.loftwah.com/share/who-keeps-the-map#trailer",
    environment: "local",
    project: "Composer",
    title: "Keep a Copy",
  };
  const resolve = async (target) => {
    if (target.revision !== "a".repeat(64)) throw new Error("stale target");
    return context;
  };
  const input = {
    action: "open",
    requestId: crypto.randomUUID(),
    incident: true,
    kind: "problem",
    note: "  Keep the opening.\nRevisit the insert.  ",
    target,
  };
  const save = (value, owner = "admin") =>
    saveOwnerFeedback(db, owner, feedbackMutation.parse(value), resolve);
  const update = (action, revision, note) => ({
    action,
    revision,
    note,
    requestId: crypto.randomUUID(),
    threadId: input.requestId,
  });
  return { db, sql, input, save, update };
}
