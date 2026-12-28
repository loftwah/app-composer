import { APP_WORKER_IDENTITIES } from "../../lib/app-provider-identity.ts";
import {
  agentEvidence,
  type AgentGrantSnapshot,
  type AgentGrantView,
} from "../../lib/agent-proposal-contract.ts";
import type { WatchView } from "../../lib/watch-ci-workflow.ts";
import { canBrief, proposalGoal } from "../proposals/goal.ts";

export function matchingGrants(
  watch: WatchView,
  snapshot: AgentGrantSnapshot,
  now = Date.now(),
) {
  const target = watch.target,
    job = watch.state?.latest;
  if (
    !watch.brief ||
    watch.stale ||
    !target ||
    !job?.jobId ||
    !watch.state?.lastRead ||
    now - watch.state.lastRead >= 600000 ||
    watch.actor !== snapshot.self ||
    watch.workspace !== snapshot.workspace.id
  )
    return [];
  return snapshot.grants.filter(
    (grant) =>
      canBrief(snapshot, grant, now) &&
      grant.connection.issued &&
      grant.mode === "proposal-only" &&
      ["local", "preview"].includes(grant.environment.kind) &&
      snapshot.apps.includes(grant.app) &&
      APP_WORKER_IDENTITIES.some(
        (record) =>
          record.app === grant.app &&
          record.repo === "https://github.com/" + target.repository,
      ),
  );
}

export function ciBrief(
  watch: WatchView,
  snapshot: AgentGrantSnapshot,
  grant: AgentGrantView,
  now = Date.now(),
) {
  const valid = matchingGrants(watch, snapshot, now).find(
    (g) => g.id === grant.id,
  );
  const job = watch.state?.latest;
  if (
    !valid ||
    !job?.jobId ||
    !watch.state?.lastRead ||
    !watch.target ||
    valid.connection.issuedAt !== grant.connection.issuedAt
  )
    throw Error("Check this connection and failure again.");
  const repository = "https://github.com/" + watch.target.repository;
  const source = repository + "/actions/runs/" + job.run + "/job/" + job.jobId;
  const evidence = agentEvidence.parse({
    id: "ci-" + job.jobId,
    kind: "public-ci",
    source,
    environment: grant.environment.id,
    observedAt: new Date(watch.state.lastRead).toISOString(),
    summary:
      "Job " +
      job.jobId +
      " failed at step " +
      job.step +
      " on " +
      job.sha +
      ", attempt " +
      job.attempt +
      ". Public CI evidence only. No local or hosted environment result is implied.",
  });
  const prompt = proposalGoal(
    snapshot,
    grant,
    "Investigate the reported failure at " +
      job.sha +
      ". Verify the repository and revision before proposing a cause and a test that could disprove it. Stop if the grant cannot cover the job.",
    now,
  );
  return [
    prompt,
    JSON.stringify({ repository, commit: job.sha, evidence: [evidence] }),
  ].join("\n");
}
