import { replay } from "./replay.ts";

const choice = (bestOf, draws, choices = ["Red", "Blue"]) => ({
  version: "spin-tally/1",
  choices,
  bestOf,
  draws,
});
const series = ["A", "B", "C", "D"];
export const cases = [
  [choice(1, [1]), { rounds: [1], totals: [0, 1], winner: 1 }],
  [choice(3, [0, 0]), { rounds: [0, 0], totals: [2, 0], winner: 0 }],
  [choice(3, [0, 1, 1]), { rounds: [0, 1, 1], totals: [1, 2], winner: 1 }],
  [
    choice(3, [1, 2, 3, 3], series),
    { rounds: [1, 2, 3, 3], totals: [0, 1, 1, 2], winner: 3 },
  ],
  [choice(0, [0, 1]), { rounds: [0, 1], totals: [1, 1], winner: -1 }],
  [choice(0, [1, 1, 0]), { rounds: [1, 1, 0], totals: [1, 2], winner: 1 }],
  [choice(3, [1, 2, 3, 0], series), { error: "ineligible" }],
  [choice(1, [1, 0]), { error: "extra" }],
  [choice(1, [1], ["A", " a "]), { error: "config" }],
  [choice(1, [1], ["A"]), { error: "config" }],
  [choice(2, [1]), { error: "config" }],
  [choice(1, [2]), { error: "ineligible" }],
  [choice(0, [-1]), { error: "ineligible" }],
  [choice(1), { error: "missing" }],
  [choice(3, [1, 0]), { error: "missing" }],
  [choice(3, [1, 2, 3], series), { error: "missing" }],
  [null, { error: "version" }],
];
export function verify() {
  for (const [data, expected] of cases) {
    if (JSON.stringify(replay(data)) !== JSON.stringify(expected))
      throw Error("Replay differs for " + JSON.stringify(data));
  }
  const long = replay(
    choice(
      0,
      Array.from({ length: 10000 }, (_, i) => i % 2),
    ),
  );
  if (long.winner !== -1 || long.totals.join() !== "5000,5000")
    throw Error("Open tally mismatch");
  return cases.length + 1;
}
export const fixture = cases[3][0];
