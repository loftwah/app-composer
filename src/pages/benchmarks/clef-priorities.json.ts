import trial from "../../data/composer-priority-evaluation.json" with { type: "json" };
import build from "../../lib/build.json" with { type: "json" };
import { comparePriorityOrders } from "../../lib/composer-priority-agreement.mjs";

export const GET = () => {
  const { baseline, clef, reorderedClef, baselineMethod, ownerHeldOutCount } = trial.comparison;
  return Response.json({
    schema: "composer-public-clef-priorities-v1",
    source: `https://github.com/loftwah/app-composer/blob/${build.commit}/src/data/composer-priority-evaluation.json`,
    evaluatedAt: trial.evaluatedAt,
    model: trial.model,
    rubricVersion: trial.rubricVersion,
    baselineMethod,
    candidates: trial.assessments.map(({ id, sourceUrl, sourceUpdatedAt, sourceHash }) => ({
      id, sourceUrl, sourceUpdatedAt, sourceHash,
    })),
    orders: { baseline, original: clef, reversed: reorderedClef },
    agreement: {
      baselineVsOriginal: comparePriorityOrders(baseline, clef),
      baselineVsReversed: comparePriorityOrders(baseline, reorderedClef),
      originalVsReversed: comparePriorityOrders(clef, reorderedClef),
    },
    requests: trial.runs.map(({ order, startedAt, latencyMs, inputHash, questions, inputTokens, outputTokens }) => ({
      order, startedAt, latencyMs, inputHash, questions, inputTokens, outputTokens,
    })),
    estimatedUsd: trial.usage.estimatedUsd,
    billedUsd: null,
    ownerHeldOutCount,
    ownerRatedAccuracy: null,
  }, { headers: { "X-Content-Type-Options": "nosniff" } });
};
