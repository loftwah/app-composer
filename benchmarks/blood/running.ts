// Same tally strategy as Blood, including early wins and leader-only tie-breaks.
// Keep the actual product validator for non-ASCII input.
import { validateSpinConfig } from "../../src/lib/spin-protocol.mjs";
export function running(data: any) {
  if (data?.version !== "spin-tally/1") return { error: "version" };
  const { choices, bestOf, draws } = data;
  if (
    !Array.isArray(choices) ||
    choices.length < 2 ||
    choices.length > 160 ||
    !Number.isInteger(bestOf) ||
    bestOf < 0 ||
    bestOf > 21 ||
    (bestOf !== 0 && bestOf % 2 === 0)
  )
    return { error: "config" };
  if (
    choices.every(
      (label) => typeof label === "string" && !/[^\x00-\x7f]/.test(label),
    )
  ) {
    const keys = new Set<string>();
    for (const label of choices) {
      const key = label.trim().toLowerCase();
      if (
        !key ||
        key.length > 56 ||
        /[\x00-\x1f\x7f]/.test(key) ||
        keys.has(key)
      )
        return { error: "config" };
      keys.add(key);
    }
  } else if (
    !validateSpinConfig({ question: "Recorded draw", entries: choices, bestOf })
  )
    return { error: "config" };
  if (!Array.isArray(draws) || !draws.length) return { error: "missing" };
  const totals = Array(choices.length).fill(0);
  let winner = -1,
    high = 0;
  for (let i = 0; i < draws.length; i++) {
    if (bestOf && winner >= 0) return { error: "extra" };
    const j = draws[i];
    if (
      !Number.isInteger(j) ||
      j < 0 ||
      j >= choices.length ||
      (bestOf && i >= bestOf && totals[j] !== high)
    )
      return { error: "ineligible" };
    high = Math.max(high, ++totals[j]);
    if (
      bestOf === 0
        ? i + 1 < draws.length
        : choices.length === 2
          ? high <= bestOf / 2
          : i + 1 < bestOf
    )
      continue;
    for (let k = 0; k < totals.length; k++) {
      if (totals[k] !== high) continue;
      if (winner >= 0) {
        winner = -1;
        break;
      }
      winner = k;
    }
  }
  if (bestOf && winner < 0) return { error: "missing" };
  return { rounds: draws, totals, winner };
}
