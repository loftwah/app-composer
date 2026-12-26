// Keep tenancy, revision and the job id with Composer's existing proposal contract.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { workspaceForUser } from "../../../src/lib/stacks.mjs";
import { fixture, user } from "../../../tests/helpers/resource-fixture.mjs";
import {
  inspectSource,
  checkSource,
} from "../../../scripts/lib/agent-source.mjs";
import {
  createAgentBriefing,
  provisionAgentGrant,
  reviewAgentProposal,
  prepareAgentHandoff,
  submitAgentProposal,
  verifyAgentProposal,
  issueAgentGrantConnection,
  readAgentGrantScope,
  revokeAgentGrant,
} from "../../../src/lib/agent-proposals.ts";

export async function withHandoffs(run, config) {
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
    const jobs = [];
    const now = "2026-12-20T01:00:00Z";
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    for (const suite of config?.projects ?? ["flow-01", "obs-01"]) {
      const owner = { id: "owner-" + suite, name: "Fixture " + suite };
      const workspace = (await workspaceForUser(db, { ...user, ...owner })).id;
      const environment = {
        id: "env-workspace",
        kind: "local",
        account: "fixture",
      };
      const scope = {
        workspace,
        app: config?.app ?? "benchmarks",
        rolePack: "programmer",
        agent: { id: "agent:local", name: "Fixture editor" },
        environment,
      };
      const grant = await provisionAgentGrant(
        db,
        {
          ...scope,
          owner,
          issuedBy: owner.name,
          fallback: { id: "owner-backup", name: "Fixture backup" },
          expiresAt: "2026-12-21T00:00:00Z",
        },
        { now },
      );
      const auth = config
        ? {
            workspace,
            grant: grant.id,
            token: (
              await issueAgentGrantConnection(
                db,
                { workspace, grant: grant.id, actor: owner },
                { now },
              )
            ).connection.token,
          }
        : null;
      const path = config?.path ?? "benchmarks/suites/" + suite + ".json";
      const source = inspectSource({ kind: "local-path", path }, root, now);
      const evidence = [
        {
          id: suite,
          kind: "test",
          environment: environment.id,
          observedAt: now,
          source: "local://" + path,
          summary:
            config?.summary ??
            "Repository suite definition for this isolated export.",
        },
      ];
      const brief = await createAgentBriefing(
        db,
        { workspace, grant: grant.id, asOf: now, evidence },
        { now },
      );
      const change = config?.change ?? {
        kind: "actions",
        summary: "Prepare a portable list of checks.",
        actions: [
          {
            op: "create",
            target: "report.json",
            detail:
              "Extract the suite description and check IDs. Include a binary checksum.",
          },
        ],
      };
      const { view } = await submitAgentProposal(
        db,
        {
          ...scope,
          action: "submit",
          grant: grant.id,
          briefing: brief.id,
          source: { kind: "local-path", path },
          evidence: [suite],
          risk: "low",
          change,
        },
        { now, source },
      );
      const options = { now, sourceCheck: checkSource(source, root, now) };
      const review = {
        workspace,
        proposal: view.id,
        actor: owner,
        environment: environment.id,
        expectedDigest: view.digest,
      };
      await reviewAgentProposal(
        db,
        {
          ...review,
          action: "review",
          decision: "accept",
          expectedVersion: view.version,
          reason: "Only this local fixture may change.",
        },
        options,
      );
      const { artifact } = await prepareAgentHandoff(
        db,
        { ...review, action: "handoff", destination: "existing-delivery-flow" },
        options,
      );
      assert.equal(artifact.execution, "not-performed");
      jobs.push({
        job: artifact.id,
        owner,
        async revoke() {
          await revokeAgentGrant(
            db,
            {
              workspace,
              grant: grant.id,
              actor: owner,
              reason: "The test is complete.",
            },
            { now },
          );
        },
        workspace,
        source: readFileSync(
          new URL("../../../" + path, import.meta.url),
          "utf8",
        ),
        async authorise(selected, observedAt = now) {
          if (auth) {
            const scopeCheck = await readAgentGrantScope(db, auth, {
              now: observedAt,
            });
            assert.equal(scopeCheck.app, scope.app);
          }
          const verified = await verifyAgentProposal(
            db,
            { workspace: selected, proposal: view.id },
            {
              now: observedAt,
              sourceCheck: checkSource(source, root, observedAt),
            },
          );
          assert(verified.ok && verified.acceptedMatchesCurrent);
          assert.equal(artifact.digest, verified.acceptedDigest);
          assert.equal(artifact.proposalVersion, verified.versionNumber);
          assert.equal(artifact.workspace, selected);
          assert.deepEqual(artifact.change, view.change);
          return structuredClone(artifact);
        },
      });
    }
    assert.notEqual(jobs[0].workspace, jobs[1].workspace);
    await run(jobs, f);
  } finally {
    f.close();
  }
}
