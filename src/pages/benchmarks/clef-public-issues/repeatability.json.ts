import original from "../../../../docs/evaluations/clef-public-issues-20261203.json" with { type: "json" };
import repeat from "../../../../docs/evaluations/clef-public-issues-repeat-20261203.json" with { type: "json" };
import outcomes from "../../../../docs/evaluations/clef-public-issues-outcomes-20261203.json" with { type: "json" };
import laterOutcomes from "../../../../docs/evaluations/clef-public-issues-later-outcomes-20261203.json" with { type: "json" };
import build from "../../../lib/build.json" with { type: "json" };
import { averageRankOutcomeComparison, comparePublicIssueRepeats, nonBenchmarkReceiptWindow, publicIssueReceiptRankings } from "../../../lib/composer-priority-agreement.mjs";

const sourceRoot = `https://github.com/loftwah/app-composer/blob/${build.commit}/docs/evaluations/`;

export const GET = () => {
  const comparison = comparePublicIssueRepeats(original, repeat);
  if (!comparison) throw new Error("The saved Clef runs used different inputs or rubric definitions.");

  const trials = [
    { trial: original, source: sourceRoot + "clef-public-issues-20261203.json" },
    { trial: repeat, source: sourceRoot + "clef-public-issues-repeat-20261203.json" },
  ];
  return Response.json({
    schema: "composer-public-clef-repeatability-v1",
    model: original.model,
    rubricVersion: original.rubricVersion,
    candidates: original.assessments.length,
    sameInput: comparison.sameInput,
    candidateRanks: comparison.candidateRanks,
    averageRankComparison: averageRankOutcomeComparison(comparison.candidateRanks, [outcomes, laterOutcomes]),
    trials: trials.map(({ trial, source }, index) => ({
      source,
      evaluatedAt: trial.evaluatedAt,
      runs: trial.runs.map(({ order, inputHash, latencyMs, inputTokens, rank }) => ({
        order, inputHash, latencyMs, inputTokens, rank,
      })),
      acrossOrders: comparison.acrossOrders[index],
      estimatedUsd: trial.usage.estimatedUsd,
    })),
    deliveryOutcomeSample: {
      source: sourceRoot + "clef-public-issues-outcomes-20261203.json",
      methodology: sourceRoot + "clef-public-issues-20261203.md#release-receipts-after-the-repeat",
      ...outcomes,
      rankings: publicIssueReceiptRankings(original, repeat, outcomes.receipts),
      excludingBenchmarkWork: nonBenchmarkReceiptWindow(original, repeat, outcomes),
    },
    laterDeliveryOutcomeSample: {
      source: sourceRoot + "clef-public-issues-later-outcomes-20261203.json",
      methodology: sourceRoot + "clef-public-issues-20261203.md#following-75-minutes",
      ...laterOutcomes,
      rankings: publicIssueReceiptRankings(original, repeat, laterOutcomes.receipts),
      excludingBenchmarkWork: nonBenchmarkReceiptWindow(original, repeat, laterOutcomes),
    },
    ownerRatedAccuracy: null,
    billedUsd: null,
  }, { headers: { "X-Content-Type-Options": "nosniff" } });
};
