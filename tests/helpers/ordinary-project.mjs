import fs from "node:fs";
import {
  openLocalDatabase,
  ensureWorkspace,
} from "../../scripts/lib/agent-proposal-local-db.mjs";
import * as ap from "../../src/lib/agent-proposals.ts";

export const origin = "https://composer.loftwah.com",
  ws = "fictional-alpine",
  who = { id: "ordinary-alpine", name: "Alex Vale", role: 20 },
  fallback = { id: "fictional-foreman", name: "Robin Lee", role: 20 };
export async function setup(file) {
  const d = openLocalDatabase(file);
  const { sqlite, db } = d;
  sqlite.exec(fs.readFileSync("migrations/0012_workflows.sql", "utf8"));
  ensureWorkspace(sqlite, ws, "Alpine notebook");
  for (const [person, role] of [
    [who, "owner"],
    [fallback, "editor"],
  ]) {
    sqlite
      .prepare(
        "INSERT INTO creator_members (workspace_id,user_id,role,display_name,email) VALUES (?,?,?,?,?)",
      )
      .run(ws, person.id, role, person.name, "member@example.test");
  }
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const grant = await ap.provisionAgentGrant(
    db,
    {
      workspace: ws,
      app: "guestbook",
      environment: {
        id: "alpine-preview",
        kind: "preview",
        account: "alpine-lab",
      },
      rolePack: "programmer",
      agent: { id: "agent:alpine", name: "Alpine editor" },
      owner: { id: who.id, name: who.name },
      fallback: { id: fallback.id, name: fallback.name },
      issuedBy: who.name,
      expiresAt: new Date(Date.now() + 3600000)
        .toISOString()
        .replace(/\.\d+Z$/, "Z"),
    },
    { now },
  );
  const issued = await ap.issueAgentGrantConnection(
    db,
    { workspace: ws, grant: grant.id, actor: { id: who.id, name: who.name } },
    { now },
  );
  d.close();
  return { grant: grant.id, token: issued.connection.token, now };
}
export function runtime(d) {
  return {
    DB: d.db,
    PUBLIC_ORIGIN: origin,
    RESOURCE_ACCOUNT_ID: "alpine-lab",
    RESOURCE_ENVIRONMENT: "preview",
  };
}
