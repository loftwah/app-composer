import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { watchWorkflow, type WatchView } from "./watch-ci-workflow.ts";
import {
  adminDecisions,
  type Decision,
} from "./portfolio-decision-contract.ts";
import { storeDecisionBrief } from "./portfolio-decisions.ts";
export const ciChoice = z.strictObject({
  workspace: z.string().regex(/^[a-z0-9-]{6,64}$/),
  actor: z.string().min(1).max(128),
  membership: z.string().min(1).max(512),
  expected: z.number().int().nonnegative(),
  confirm: z
    .string()
    .regex(/^ci-[a-f0-9]{56}$/)
    .optional(),
});
const changed = () =>
  Error("Refresh the current failure before asking for a decision.");
export async function incidentChoice(view: WatchView): Promise<Decision> {
  const brief = view.brief;
  if (!brief || view.stale) throw changed();
  const { request } = brief;
  const { target, sha, run, jobId, attempt, step } = request;
  if (!jobId) throw changed();
  const key = JSON.stringify([
    "watch-ci-choice/1",
    view.actor,
    view.membership,
    target,
    sha,
    run,
    attempt,
    step,
    jobId,
    request.excerpt,
  ]);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key),
  );
  const id =
    "ci-" +
    Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 56);
  return {
    id,
    project: "Watch CI",
    category: "Workflow",
    tags: ["CI", "Investigation"],
    maxSelections: 1,
    blindReview: true,
    question: "What should we investigate first for job " + jobId + "?",
    context:
      "At revision " +
      sha +
      ", step " +
      step +
      " failed on attempt " +
      attempt +
      " of " +
      target.workflow +
      " in " +
      target.repository +
      ". " +
      (brief.source === "local evidence"
        ? "Locally reported evidence. "
        : "Public log evidence. ") +
      request.excerpt +
      " This decision records an investigation preference for that job. Check the current watch before acting. It cannot rerun CI, change code or clear a hold.",
    reviewCopy: {
      title: "Investigate the failing job",
      explanation:
        "Choose whether to reproduce the failure or check the build environment first. The answer guides a human review of job " +
        jobId +
        ".",
    },
    options: [
      {
        id: "reproduce",
        title: "Reproduce the failed step",
        pitch: brief.verify,
        outcome:
          "Report the smallest example that reproduces the failure, or the evidence against it.",
        pro: "Tests the suspected fault directly.",
        con: "A different environment can hide the failure.",
      },
      {
        id: "environment",
        title: "Check what changed in CI",
        pitch:
          "Compare the runner, dependencies and workflow with an earlier passing job before touching the application.",
        outcome:
          "Report the first unexplained difference or say which evidence was missing.",
        pro: "Can identify a change outside the application.",
        con: "The same environment can still contain a faulty change.",
      },
    ],
    sources: [
      {
        label: "Failed job " + jobId + " · attempt " + attempt,
        url:
          "https://github.com/" +
          target.repository +
          "/actions/runs/" +
          run +
          "/job/" +
          jobId,
      },
      {
        label: "Source at " + sha.slice(0, 9),
        url: "https://github.com/" + target.repository + "/commit/" + sha,
      },
    ],
  };
}
export async function watchChoice(
  db: D1Database,
  owner: string,
  input: z.infer<typeof ciChoice>,
  now = Date.now(),
) {
  const load = async () => {
    if (
      input.actor !== owner ||
      !(await db
        .prepare("SELECT 1 FROM users WHERE id=? AND disabled=0 AND role=50")
        .bind(owner)
        .first())
    )
      throw changed();
    const view = await watchWorkflow(
      db,
      owner,
      { workspace: input.workspace, action: "watch-ci" },
      false,
      now,
    );
    if (
      view.membership !== input.membership ||
      view.revision !== input.expected
    )
      throw changed();
    return incidentChoice(view);
  };
  const decision = await load();
  if (input.confirm) {
    if (input.confirm !== decision.id) throw changed();
    await storeDecisionBrief(db, owner, decision, {
      workspace: input.workspace,
      revision: input.expected,
      membership: JSON.parse(input.membership)[2],
      after: now - 600000,
    });
  }
  const row = await db
    .prepare(
      `SELECT b.brief,(SELECT MAX(r.revision) FROM composer_decision_responses r WHERE r.owner_id=b.owner_id AND r.decision_id=b.decision_id) AS response
 FROM composer_decision_briefs b WHERE b.owner_id=? AND b.decision_id=?`,
    )
    .bind(owner, decision.id)
    .first<{ brief: string; response: number | null }>();
  if (
    (row && row.brief !== JSON.stringify(decision)) ||
    (input.confirm && !row)
  )
    throw changed();
  if ((await load()).id !== decision.id) throw changed();
  return {
    decision,
    href: row ? adminDecisions + "?id=" + decision.id : null,
    response: row?.response ?? null,
  };
}
