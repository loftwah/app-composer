// Recheck the replay against Composer's real grant, digest and review handlers.
// These are disposable SQLite fixtures. No credentials or owner databases.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fixture, user } from "../../../tests/helpers/resource-fixture.mjs";
import { workspaceForUser } from "../../../src/lib/stacks.mjs";
import {
  inspectSource,
  checkSource,
} from "../../../scripts/lib/agent-source.mjs";
import {
  createAgentBriefing,
  provisionAgentGrant,
  reviewAgentProposal,
  revokeAgentGrant,
  submitAgentProposal,
  verifyAgentProposal,
} from "../../../src/lib/agent-proposals.ts";

export async function exerciseContract(rows, root) {
  const f = fixture();
  try {
    const { db, sqlite } = f;
    for (const file of [
      "0008_workspace_access",
      "0016_agent_proposals",
      "0018_agent_grant_connections",
    ])
      sqlite.exec(
        readFileSync(
          new URL("../../../migrations/" + file + ".sql", import.meta.url),
          "utf8",
        ),
      );
    const workspace = (await workspaceForUser(db, user)).id;
    const environment = {
      id: "env-local-obs",
      kind: "local",
      account: "fictional-lab",
    };
    const agent = { id: "agent:codex/replay", name: "Captured proposal" };
    const scope = {
      workspace,
      app: "fictional-caption-lab",
      rolePack: "programmer",
      agent,
      environment,
    };
    const owner = { id: "fixture-owner", name: "Fixture owner" };
    const now = rows[12].at;
    const grant = await provisionAgentGrant(
      db,
      {
        ...scope,
        owner,
        issuedBy: owner.name,
        fallback: { id: "fixture-backup", name: "Fixture backup" },
        expiresAt: "2026-11-20T00:00:00Z",
      },
      { now },
    );
    const evidence = rows[12].evidence.map((id) => ({
      id,
      kind: "reproduction",
      environment: environment.id,
      observedAt: now,
      source: "local://obs-01/" + id,
      summary:
        "OBS-01 caption export failure and independent guestbook control.",
    }));
    const brief = await createAgentBriefing(
      db,
      { workspace, grant: grant.id, asOf: now, evidence },
      { now },
    );
    const path = join(root, "obs-01.json");
    writeFileSync(
      path,
      readFileSync(new URL("../../fixtures/obs-01.json", import.meta.url)),
      { flag: "wx" },
    );
    const source = inspectSource({ kind: "local-path", path }, root, now);
    const submit = (at) =>
      submitAgentProposal(
        db,
        {
          ...scope,
          action: "submit",
          grant: grant.id,
          briefing: brief.id,
          source: { kind: "local-path", path: source.path },
          evidence: rows[12].evidence,
          risk: "low",
          change: rows[12].proposal,
        },
        { now: at, source: { ...source, checkedAt: at } },
      );
    const { view } = await submit(now);
    const retry = await submit(rows[13].at);
    assert.equal(retry.deduplicated, true);
    assert.equal(retry.view.id, view.id);
    assert.equal(
      sqlite.prepare("SELECT count(*) n FROM creator_agent_proposals").get().n,
      1,
    );
    const revoked = rows[16].at;
    await revokeAgentGrant(
      db,
      {
        workspace,
        grant: grant.id,
        actor: owner,
        reason: "Stop the local proposal rehearsal.",
      },
      { now: revoked },
    );
    await assert.rejects(submit(revoked), { code: "GRANT_REVOKED" });
    writeFileSync(path, "fictional owner edit");
    const at = rows[17].at;
    const verification = await verifyAgentProposal(
      db,
      { workspace, proposal: view.id },
      { now: at, sourceCheck: checkSource(source, root, at) },
    );
    assert.equal(verification.source.state, "stale");
    const decision = await reviewAgentProposal(
      db,
      {
        action: "review",
        workspace,
        proposal: view.id,
        environment: environment.id,
        decision: "reject",
        actor: owner,
        reason: rows[21].denial,
        expectedDigest: view.digest,
        expectedVersion: view.version,
      },
      { now: rows[21].at, sourceCheck: checkSource(source, root, rows[21].at) },
    );
    assert.equal(decision.view.state, "rejected");
    assert.equal(readFileSync(path, "utf8"), "fictional owner edit");
    return {
      digest: view.digest,
      id: view.id,
      stored: 1,
      duplicate: "deduplicated",
      revoked: "denied",
      source: verification.source.state,
      review: decision.view.state,
    };
  } finally {
    f.close();
  }
}
