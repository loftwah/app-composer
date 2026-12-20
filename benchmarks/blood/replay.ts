// This experiment scores an already recorded draw. Production receipt
// verification and random selection remain in the Spin protocol.
import {
  spinProgress,
  validateSpinConfig,
} from "../../src/lib/spin-protocol.mjs";

type Recording = {
  version: "spin-tally/1";
  choices: string[];
  bestOf: number;
  draws: number[];
};
type Score = { rounds: number[]; totals: number[]; winner: number };
type Problem = {
  error: "version" | "config" | "missing" | "extra" | "ineligible";
};

export function replay(data: unknown): Score | Problem {
  const input = data as Partial<Recording> | null;
  if (input?.version !== "spin-tally/1") return { error: "version" };
  const config = validateSpinConfig({
    question: "Recorded draw",
    entries: input.choices,
    bestOf: input.bestOf,
  });
  if (!config) return { error: "config" };
  const draws = input.draws;
  if (!Array.isArray(draws) || !draws.length) return { error: "missing" };
  const rounds: { winner: number }[] = [];
  const open = config.bestOf === 0;
  for (const winner of draws) {
    if (open) {
      if (
        !Number.isInteger(winner) ||
        winner < 0 ||
        winner >= config.entries.length
      )
        return { error: "ineligible" };
    } else {
      const progress = spinProgress(config, rounds);
      if (progress.winner !== -1) return { error: "extra" };
      if (!progress.eligible.includes(winner)) return { error: "ineligible" };
    }
    rounds.push({ winner });
  }
  const { totals, winner } = spinProgress(config, rounds, true);
  if (!open && winner < 0) return { error: "missing" };
  return { rounds: [...draws], totals, winner };
}
