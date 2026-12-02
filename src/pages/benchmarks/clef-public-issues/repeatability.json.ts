import original from "../../../../docs/evaluations/clef-public-issues-20261203.json" with { type: "json" };
import repeat from "../../../../docs/evaluations/clef-public-issues-repeat-20261203.json" with { type: "json" };
import build from "../../../lib/build.json" with { type: "json" };
import { comparePriorityOrders } from "../../../lib/composer-priority-agreement.mjs";

const sourceRoot = `https://github.com/loftwah/app-composer/blob/${build.commit}/docs/evaluations/`;

export const GET = () => {
  if (original.runs.length !== 2 || repeat.runs.length !== 2 ||
      original.model !== repeat.model || original.rubricVersion !== repeat.rubricVersion ||
      original.runs.some(({ order, inputHash }, index) =>
        repeat.runs[index]?.order !== order || repeat.runs[index].inputHash !== inputHash))
    throw new Error("The saved Clef runs used different inputs or rubric definitions.");

  const trials = [
    { trial: original, source: sourceRoot + "clef-public-issues-20261203.json" },
    { trial: repeat, source: sourceRoot + "clef-public-issues-repeat-20261203.json" },
  ];
  return Response.json({
    schema: "composer-public-clef-repeatability-v1",
    model: original.model,
    rubricVersion: original.rubricVersion,
    candidates: original.assessments.length,
    sameInput: original.runs.map(({ order, inputHash, rank }, index) => ({
      order, inputHash, ...comparePriorityOrders(rank, repeat.runs[index].rank),
    })),
    trials: trials.map(({ trial, source }) => ({
      source,
      evaluatedAt: trial.evaluatedAt,
      runs: trial.runs.map(({ order, inputHash, latencyMs, inputTokens, rank }) => ({
        order, inputHash, latencyMs, inputTokens, rank,
      })),
      acrossOrders: comparePriorityOrders(trial.runs[0].rank, trial.runs[1].rank),
      estimatedUsd: trial.usage.estimatedUsd,
    })),
    ownerRatedAccuracy: null,
    billedUsd: null,
  }, { headers: { "X-Content-Type-Options": "nosniff" } });
};
