import cases from "../../benchmarks/maestro-identity/cases.json" with { type: "json" };
import receipts from "../../benchmarks/maestro-identity/results.json" with { type: "json" };
import catalogue from "./maestro-brand-share.json" with { type: "json" };
import type { Decision } from "./portfolio-decision-contract.ts";

export const identityBrief = "maestro-brand-logo";
export const studyUrl = "/benchmarks/maestro-identity";
const percent = (value: number) => Number((value * 100).toFixed(2));
const names = new Map(
  catalogue.map((a) => [a.id.slice(14), a.title.replace("Maestro · ", "")]),
);
names.set("maestro-ink", "Ink");
names.set("current-mark", "Orange blocks");
names.set("uncertain", "No choice");
const name = (id: string) => names.get(id) ?? id;
const path = (id: string) => cases.assets.find((a) => a.id === id)!.path;
export const marks = cases.marks.map((mark) => ({
  ...mark,
  title: name(mark.id),
  path: path(mark.id),
  kit:
    mark.id === "current-mark"
      ? "blocks"
      : mark.id === "maestro-ink"
        ? "ink"
        : mark.id.slice(5),
}));
export const identityResults = { cases, receipts };

type Answer = {
  choice: string;
  probabilities: Record<string, number>;
  confidence: number;
};
function rank(
  answer: { choice: string; probabilities: object },
  order: string[],
) {
  return Object.entries(answer.probabilities)
    .map(([slot, value]) => {
      const position = slot === "uncertain" ? null : Number(slot.slice(5));
      const id = position === null ? "uncertain" : order[position - 1];
      return {
        id,
        title: name(id),
        position,
        probability: percent(value),
        first: answer.choice === slot,
      };
    })
    .sort((a, b) => b.probability - a.probability);
}
export const runs = receipts.runs.map((r, i) => {
  const c = cases.cases[i];
  return {
    id: r.id,
    order: c.order,
    request: r.requestHash,
    tokens: r.inputTokens,
    time: r.elapsedMs,
    start: r.start,
    bytes: c.decodedBytes,
    symbol: rank(r.answers.symbol, c.order),
    scale: rank(r.answers.scale, c.order),
    motif: r.answers.collection?.choice,
    pairs: r.answers.variants?.choice,
  };
});
const attribution = cases.cases[2];
export const items = attribution.order.map((id, index) => {
  const key = "image_" + (index + 1);
  const answer = (
    receipts.runs[2].answers as unknown as Record<string, Answer>
  )[key];
  const criteria = (
    attribution.questions as unknown as Record<
      string,
      { criteria: Record<string, string> }
    >
  )[key].criteria;
  return {
    id,
    title: name(id),
    path: path(id),
    expected: criteria[attribution.expected[index]],
    answer: criteria[answer.choice],
    probability: percent(answer.probabilities[answer.choice]),
    correct: attribution.expected[index] === answer.choice,
  };
});
export const matched = items.filter((i) => i.correct).length;
export const tokens = runs.reduce((n, r) => n + r.tokens, 0);
export const winners = runs.map((r) => ({
  id: r.id,
  symbol: r.symbol.find((a) => a.first)!,
  scale: r.scale.find((a) => a.first)!,
}));

// A read-only comparison, kept separate from recommendation and owner response.
export function identityEvidence(decision: Decision) {
  if (decision.id !== identityBrief) return;
  const historical = marks.filter((m) => m.capture);
  if (
    decision.options.length !== historical.length ||
    historical.some(
      (m) =>
        !decision.options.some(
          (o) => o.id === m.id && o.capture?.digest === m.capture,
        ),
    ) ||
    receipts.runs.some(
      (r, i) =>
        r.status !== "observed" ||
        r.requestHash !== cases.cases[i]?.requestHash,
    )
  )
    return { status: "unavailable" as const, studyUrl };
  return {
    status: "inconclusive" as const,
    studyUrl,
    matched,
    total: items.length,
    winners,
    study: receipts.study,
    marks,
  };
}
