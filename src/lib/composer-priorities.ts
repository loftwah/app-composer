import type { D1Database } from "@cloudflare/workers-types";
import comparison from "../data/composer-priority-evaluation.json";
import issueTrial from "../../docs/evaluations/clef-public-issues-20261203.json" with { type: "json" };
import issueRepeat from "../../docs/evaluations/clef-public-issues-repeat-20261203.json" with { type: "json" };
import issueOutcomes from "../../docs/evaluations/clef-public-issues-outcomes-20261203.json" with { type: "json" };
import laterIssueOutcomes from "../../docs/evaluations/clef-public-issues-later-outcomes-20261203.json" with { type: "json" };
import { averageRankOutcomeComparison, comparePublicIssueRepeats, nonBenchmarkReceiptWindow } from "./composer-priority-agreement.mjs";
import {
  blueskyObservationSchedule,
  blueskyObservationSchema,
  blueskyObservationEvidence,
  compareBlueskyObservationEvidence,
  type BlueskyObservation,
} from "./bluesky-observation-contract.ts";
import {
  isBlockedPriorityIssue,
  readComposerReceiptHistory,
  readComposerPriorityIssues,
  readPortfolioPrioritySources,
} from "./command-centre.ts";
import { findIssueReleaseReceipt } from "./command-centre-contract.ts";
import {
  blueskyExperimentId,
  blueskyExperimentUrl,
  composerPriorityDecision,
  composerFocusDecisionUrl,
  composerPrioritiesUrl,
  priorityCandidates,
  priorityIssueForChoice,
  priorityDecisionId,
  requestPriorityEvidence,
  usePriorityRecommendation,
} from "./composer-priority-decision.ts";
import { priorityEvaluationAge, rubricVersion } from "./composer-priority-rubric-version.mjs";
import { interpretDecision } from "./decision-review.ts";
import { shareItemHref } from "./share-calendar.ts";
import { decisionHistory } from "./portfolio-decisions.ts";
import {
  type DecisionResponse,
} from "./portfolio-decision-contract.ts";

const repository = "https://github.com/loftwah/app-composer";
const experimentTitle = "Review the Bluesky film placement";
const issueRepeatability = comparePublicIssueRepeats(issueTrial, issueRepeat);
const issueReceiptWindows = issueRepeatability && [issueOutcomes, laterIssueOutcomes]
  .map((sample) => nonBenchmarkReceiptWindow(issueTrial, issueRepeat, sample));
const averageRankComparison = issueRepeatability && averageRankOutcomeComparison(
  issueRepeatability.candidateRanks, [issueOutcomes, laterIssueOutcomes],
);

function readPriorityChoice(response: DecisionResponse | null) {
  const choice = response?.selected[0];
  const candidate = priorityIssueForChoice(choice);
  const interpretation = interpretDecision(
    composerPriorityDecision,
    response,
  )?.kind;
  const status =
    choice === "defer-this-question"
      ? "deferred"
      : choice === "delegate-this-question"
        ? "delegated"
        : choice === requestPriorityEvidence
          ? "needs-evidence"
          : interpretation === "rejects-premise" || interpretation === "mixed"
            ? "rejected"
            : candidate || choice === blueskyExperimentId
              ? "pinned"
              : choice && choice !== usePriorityRecommendation
                ? "rejected"
                : "recommendation";
  return {
    status,
    candidate: status === "pinned" ? (choice ?? null) : null,
    title: status === "pinned" ? (candidate?.title ?? experimentTitle) : null,
  } as const;
}

export async function readPriorityStatus(db: D1Database, owner: string) {
  let history = await decisionHistory(db, owner, priorityDecisionId);
  const latest = history.revisions[0];
  let direction: DecisionResponse | null = null;
  // Notes can reject a focus without selecting a choice. Later context does
  // not release that hold or replace another direction explicitly set earlier.
  for (;;) {
    direction = history.revisions.find((response) =>
      response.selected.length > 0 || readPriorityChoice(response).status === "rejected",
    ) ?? null;
    if (direction || !history.hasMore) break;
    history = await decisionHistory(
      db,
      owner,
      priorityDecisionId,
      history.revisions.at(-1)!.revision,
    );
  }
  return {
    ...readPriorityChoice(direction),
    revision: latest?.revision ?? 0,
    savedAt: latest?.savedAt ?? null,
    directionRevision: direction?.revision ?? null,
    directionSavedAt: direction?.savedAt ?? null,
    decisionUrl: composerFocusDecisionUrl,
    url: composerPrioritiesUrl,
  };
}

export async function readInboxPriority(
  db: D1Database, owner: string,
): Promise<InboxPriority> {
  const status = await readPriorityStatus(db, owner);
  const issue = status.status === "pinned"
    ? priorityIssueForChoice(status.candidate)
    : undefined;
  if (!issue) return status;
  const history = await readComposerReceiptHistory();
  return {
    ...status,
    issueNumber: issue.number,
    delivery: findIssueReleaseReceipt(history, issue.number) ?? null,
    deliveryUnavailable: history.state === "unknown" || Boolean(history.reason),
  };
}

async function readFilmExperiment(db: D1Database, owner: string, now: string) {
  const { atUri, cid, approvalRevision } = comparison.experiment;
  // Use the exact published receipt and an existing workspace membership. No
  // workspace is provisioned and no other publication or account is exported.
  const rows = await db
    .prepare(
      `SELECT d.workspace_id AS workspaceId,d.published_at AS publishedAt,
      d.item_id AS itemId,d.approval_revision AS approvalRevision,o.window_hours AS windowHours,
      o.due_at AS dueAt,o.attempted_at AS attemptedAt,o.retry_at AS retryAt,o.lease_until AS leaseUntil,
      o.observed_at AS observedAt,o.attempts,o.likes,o.replies,o.reposts,o.quotes,
      o.last_failure AS lastFailure,o.failed_at AS failedAt
     FROM creator_share_deliveries d
     JOIN creator_members m ON m.workspace_id=d.workspace_id AND m.user_id=? AND m.role='owner'
     LEFT JOIN creator_share_bluesky_observations o ON d.idempotency_key=o.delivery_key
     WHERE d.state='published' AND d.provider_uri=? AND d.provider_cid=? AND d.approval_revision=?
     ORDER BY d.item_id,o.window_hours`,
    )
    .bind(owner, atUri, cid, approvalRevision)
    .all<
      Omit<BlueskyObservation, "windowHours"> & {
        windowHours: BlueskyObservation["windowHours"] | null;
        workspaceId: string;
        publishedAt: string | null;
      }
    >();
  const delivery = rows.results[0];
  if (!delivery?.publishedAt) return null;
  const observations = rows.results.flatMap(
    ({ workspaceId, publishedAt: _, ...row }) =>
      workspaceId === delivery.workspaceId &&
      row.itemId === delivery.itemId &&
      row.windowHours !== null
        ? [blueskyObservationSchema.parse(row)]
        : [],
  );
  const windows = blueskyObservationSchedule(
    delivery.publishedAt,
    observations,
    now,
  ).map(({ hours, dueAt, row, status }) => ({
    hours,
    dueAt,
    status,
    observedAt: row?.observedAt ?? null,
    likes: row?.likes ?? null,
    replies: row?.replies ?? null,
    reposts: row?.reposts ?? null,
    quotes: row?.quotes ?? null,
  }));
  return {
    publishedAt: delivery.publishedAt,
    cid,
    url: blueskyExperimentUrl,
    evidenceUrl: comparison.experiment.experimentSourceUrl,
    calendarUrl: shareItemHref(delivery.workspaceId, delivery.itemId),
    approvalRevision,
    windows,
    assessmentEvidence: compareBlueskyObservationEvidence(comparison.experiment, await blueskyObservationEvidence(windows)),
  };
}

function assessmentSourceStatus(
  state: "open" | "closed" | "published" | "unknown",
  matches: boolean | null,
): "unavailable" | "closed" | "unassessed" | "matches" | "changed" {
  if (state === "unknown") return "unavailable";
  if (state === "closed") return "closed";
  if (matches === null) return "unassessed";
  return matches ? "matches" : "changed";
}

export async function readComposerPriorities(
  db: D1Database,
  owner: string,
  runtime: Parameters<typeof readComposerPriorityIssues>[0],
) {
  const now = new Date().toISOString();
  const [github, status, experiment, portfolio] = await Promise.all([
    readComposerPriorityIssues(runtime),
    readPriorityStatus(db, owner),
    readFilmExperiment(db, owner, now).catch(() => null),
    readPortfolioPrioritySources(runtime),
  ]);
  const rubricChanged = comparison.rubricVersion !== rubricVersion;
  const ageStatus = priorityEvaluationAge(comparison.evaluatedAt, now);
  const evaluationCurrent = !rubricChanged && ageStatus === "current";
  const items = priorityCandidates.map(({ number, title, outcome }) => {
    const id = `issue-${number}`;
    const live = github.issues.find((issue) => issue.number === number);
    const assessment = comparison.assessments.find((entry) => entry.id === id);
    const labels = live?.labels ?? [];
    const state = live?.state ?? "unknown";
    const assessmentSource = assessmentSourceStatus(
      state,
      assessment ? live?.revision === assessment.sourceHash : null,
    );
    return {
      id,
      title,
      outcome,
      type: "Issue" as const,
      state,
      sourceTitle: live?.title ?? null,
      sourceUrl: `${repository}/issues/${number}`,
      sourceUpdatedAt: live?.updatedAt ?? null,
      sourceRevision: live?.revision ?? null,
      labels,
      blocked: isBlockedPriorityIssue(labels),
      assessment: assessment ?? null,
      assessmentSource,
      current: evaluationCurrent && assessmentSource === "matches",
    };
  });
  const assessment = comparison.assessments.find(
    (entry) => entry.id === blueskyExperimentId,
  );
  const evidence = experiment?.assessmentEvidence;
  const experimentState = experiment ? "published" : "unknown";
  const experimentAssessmentSource = assessmentSourceStatus(
    experimentState,
    assessment ? Boolean(evidence && !evidence.windowChanged && !evidence.observationsChanged) : null,
  );
  const candidates = [
    ...items,
    {
      id: blueskyExperimentId,
      title: experimentTitle,
      outcome:
        "Check whether the observed result warrants another measurement.",
      type: "Experiment" as const,
      state: experimentState,
      sourceTitle: null,
      sourceUrl: blueskyExperimentUrl,
      sourceUpdatedAt: experiment?.publishedAt ?? null,
      sourceRevision: experiment?.cid ?? null,
      labels: [],
      blocked: false,
      assessment: assessment ?? null,
      assessmentSource: experimentAssessmentSource,
      current: evaluationCurrent && experimentAssessmentSource === "matches",
    },
  ].sort(
    (a, b) =>
      (a.assessment?.clefRank ?? Infinity) -
      (b.assessment?.clefRank ?? Infinity),
  );

  // Relative ranks rely on the full evaluated cohort, even when the
  // original first candidate itself has not changed.
  const sourceGaps = candidates.flatMap(({ id, assessmentSource }) =>
    assessmentSource === "matches" ? [] : [{ id, state: assessmentSource }],
  );
  const sharedFirst = candidates.find(({ assessment }) =>
    assessment?.clefRank === 1 && assessment.reorderedClefRank === 1,
  );
  const clefEligibility = !evaluationCurrent ? "outside-policy"
    : sourceGaps.length ? "sources-unconfirmed"
    : !sharedFirst ? "no-shared-first"
    : sharedFirst.blocked ? "first-blocked"
    : "eligible";
  const evaluatedFirst = clefEligibility === "eligible" ? sharedFirst : undefined;
  const baselineIssues = candidates
    .filter(({ state, blocked }) => state === "open" && !blocked)
    .map((candidate) => {
      const prefix = candidate.sourceTitle?.match(/^\[P([0-9])\b/i)?.[1];
      return { candidate, tier: prefix === undefined ? 2 : Number(prefix), explicit: prefix !== undefined };
    })
    .sort((a, b) => a.tier - b.tier || a.candidate.id.localeCompare(b.candidate.id, "en", { numeric: true }));
  const baseline = baselineIssues[0];
  const baselineFirst = baseline?.candidate;
  const recommendation = evaluatedFirst ?? baselineFirst ?? null;
  const recommendationMethod = evaluatedFirst
    ? "clef"
    : baselineFirst
      ? "baseline"
      : null;
  const next =
    status.status === "pinned"
      ? (candidates.find(
          ({ id, state, blocked }) =>
            id === status.candidate &&
            !blocked &&
            (state === "open" || state === "published"),
        ) ?? null)
      : status.status === "recommendation" || status.status === "delegated"
        ? recommendation
        : null;
  return {
    project: "App Composer",
    mission:
      "Help people build, ship and run useful projects. Grow sustained Cloudflare Workers AI use through real applications and workflows.",
    missionUrl: `${repository}/blob/main/PRODUCT.md#product-purpose`,
    fetchedAt: github.fetchedAt,
    evaluation: {
      model: comparison.model,
      rubricVersion: comparison.rubricVersion,
      rubric: comparison.rubric,
      configuredRubricVersion: rubricVersion,
      rubricChanged,
      ageStatus,
      evaluatedAt: comparison.evaluatedAt,
      usage: comparison.usage,
      comparison: comparison.comparison,
      publicIssueTrial: {
        url: "https://composer.loftwah.com/benchmarks/clef-public-issues.json",
        model: issueTrial.model,
        rubricVersion: issueTrial.rubricVersion,
        evaluatedAt: issueTrial.evaluatedAt,
        rubricMatches: issueTrial.rubricVersion === rubricVersion,
        ageStatus: priorityEvaluationAge(issueTrial.evaluatedAt, now),
        comparison: issueTrial.comparison,
        receiptWindows: issueReceiptWindows,
        averageRankComparison,
        repeatability: issueRepeatability && {
          url: "https://composer.loftwah.com/benchmarks/clef-public-issues/repeatability.json",
          evaluatedAt: issueRepeat.evaluatedAt,
          ...issueRepeatability,
        },
        sources: issueTrial.assessments.map(({ id, title, sourceUrl, sourceHash }) => {
          const live = github.issues.find(({ number }) => `issue-${number}` === id);
          return {
            id, title, url: sourceUrl, evaluatedSourceRevision: sourceHash,
            liveSourceRevision: live?.revision ?? null,
            state: assessmentSourceStatus(live?.state ?? "unknown", live?.revision === sourceHash),
          };
        }),
      },
    },
    candidates,
    recommendation,
    recommendationMethod,
    recommendationEvidence: {
      clefEligibility,
      sourceGaps,
      baseline: baseline ? { tier: baseline.tier, explicit: baseline.explicit, compared: baselineIssues.length } : null,
    },
    owner: status,
    next,
    experiment,
    portfolio,
  };
}

export type ComposerPriorities = Awaited<
  ReturnType<typeof readComposerPriorities>
>;
export type ComposerPriorityStatus = Awaited<
  ReturnType<typeof readPriorityStatus>
>;
export type InboxPriority = ComposerPriorityStatus & {
  issueNumber?: number;
  delivery?: ReturnType<typeof findIssueReleaseReceipt> | null;
  deliveryUnavailable?: boolean;
};
