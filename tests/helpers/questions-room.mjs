import { sqliteD1, migration } from "./stacks-sqlite.mjs";
import {
  questionsDesk,
  questionsApi,
  standalone,
} from "../../src/lib/questions-store.ts";

export const origin = "https://composer.loftwah.com";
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
export function fixture(t) {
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
