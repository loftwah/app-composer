import study from "../../docs/design-evidence/surface-design-pilot/clef-2.json" with { type: "json" };
import type { Decision } from "./portfolio-decision-contract.ts";

const criteria = ["task", "content", "character", "continuity"] as const;
const orders = ["Original", "Reversed", "Shuffled"];
const receipt =
  "https://github.com/loftwah/app-composer/blob/1d79918c2b3bfccf160c9cbac9cc53b01c3a668c/docs/design-evidence/surface-design-pilot/clef-2.json";

// This is evidence for one historical study. Resolve each answer against its
// own image order. Never turn a probability or repeated answer into a vote.
export function designEvidence(decision: Decision, saved = study) {
  if (decision.id !== "share-artwork-design-review") return;
  const unavailable = { status: "unavailable" as const, receipt };
  if (
    saved.runs.length !== 3 ||
    decision.options.length !== 9 ||
    saved.model !== study.model ||
    new Set(saved.runs.map((r) => r.request)).size !== 3
  )
    return unavailable;
  const runs = [];
  for (const [index, run] of saved.runs.entries()) {
    if (
      run.status !== 200 ||
      run.response.model !== "clef-2" ||
      run.request !== study.runs[index]?.request ||
      run.map.length !== 9 ||
      new Set(run.map.map(([id]) => id)).size !== 9 ||
      !run.map.every(([id, digest], i) => {
        const option = decision.options[study.orders[index][i]];
        return (
          !!option?.capture &&
          option.id === id &&
          option.capture.digest === digest
        );
      })
    )
      return unavailable;
    const answers = [];
    for (const criterion of criteria) {
      const answer = run.response.answers[criterion];
      const position = Number(/^option_([1-9])$/.exec(answer?.choice)?.[1]);
      const id = run.map[position - 1]?.[0];
      const probability =
        answer?.probabilities?.[
          answer.choice as keyof typeof answer.probabilities
        ];
      if (
        !id ||
        ![probability, answer.confidence].every(
          (n) => Number.isFinite(n) && n >= 0 && n <= 1,
        )
      )
        return unavailable;
      answers.push({
        criterion,
        id,
        position,
        probability,
        confidence: answer.confidence,
      });
    }
    runs.push({
      order: orders[index],
      request: run.request,
      at: run.start,
      elapsedMs: run.elapsedMs,
      inputTokens: run.response.usage.input_tokens,
      answers,
    });
  }
  if (new Set(runs.map((r) => r.answers[0].id)).size !== 3) return unavailable;
  return {
    status: "inconclusive" as const,
    reason: "order-dependent",
    model: saved.model,
    source: saved.source,
    rubric: saved.rubric,
    receipt,
    task: saved.state.task,
    questions: criteria.map((criterion) => ({
      criterion,
      question: saved.questions[criterion].instructions.split("?")[0] + "?",
    })),
    runs,
  };
}
