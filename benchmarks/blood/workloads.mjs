import { cases, fixture } from "./golden.mjs";
import { spinProgress } from "../../src/lib/spin-protocol.mjs";
export const seed = 0x51a7;
export function workloads() {
  let state = seed;
  const random = (n) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * n);
  };
  const names = [
    "Cafe\u0301",
    "Pão",
    "東京",
    "서울",
    "ΑΘΗΝΑ",
    "हिन्दी",
    "🍣",
    "البيت",
    "Thái",
    "Zürich",
  ];
  function game(count, bestOf, international = false, length = 0) {
    const choices = Array.from(
      { length: count },
      (_, i) =>
        (international ? names[random(names.length)] : "Lunch") +
        " " +
        i +
        " " +
        random(10000),
    );
    const config = { entries: choices, bestOf };
    const draws = [],
      rounds = [];
    if (!bestOf) for (let i = 0; i < length; i++) draws.push(random(count));
    else
      while (true) {
        const { winner, eligible } = spinProgress(config, rounds);
        if (winner >= 0) break;
        const j = eligible[random(eligible.length)];
        draws.push(j);
        rounds.push({ winner: j });
      }
    return { ...fixture, choices, bestOf, draws };
  }
  const varied = Array.from({ length: 2000 }, (_, i) =>
    game(2 + random(11), [1, 3, 5, 7, 9, 21][i % 6]),
  );
  const international = Array.from({ length: 1000 }, () => game(8, 5, true));
  const wide = Array.from({ length: 100 }, () => game(160, 21));
  const long = Array.from({ length: 12 }, () => game(8, 0, false, 10000));
  return {
    single: [fixture],
    repeat: Array(10000).fill(fixture),
    varied,
    international,
    wide,
    long,
  };
}
export function correctness(groups) {
  const rows = cases.map(([x]) => x);
  rows.push({
    ...fixture,
    bestOf: 0,
    draws: Array.from({ length: 10000 }, (_, i) => i % 4),
  });
  for (const count of [2, 3, 4, 160]) {
    const choices = Array.from({ length: count }, (_, i) => "Choice " + i);
    for (const bestOf of [0, 1, 3, 5, 21])
      for (let length = 0; length <= 24; length++)
        rows.push({
          ...fixture,
          choices,
          bestOf,
          draws: Array.from({ length }, (_, i) => i % count),
        });
  }
  for (const draws of [[1.5], [null], ["2"], [1, 2, -1], [1, 2, 3, 4]])
    rows.push({ ...fixture, draws });
  for (const game of groups.varied) {
    rows.push(
      { ...game, draws: game.draws.slice(0, -1) },
      { ...game, draws: [...game.draws, 0] },
    );
  }
  // Exhaust all 2- and 3-choice sequences through six rounds, including partial games.
  for (const n of [2, 3])
    for (const bestOf of [0, 1, 3, 5]) {
      const choices = fixture.choices.slice(0, n);
      function visit(draws) {
        rows.push({ ...fixture, bestOf, choices, draws });
        if (draws.length < 6) for (let j = 0; j < n; j++) visit([...draws, j]);
      }
      visit([]);
    }
  return rows;
}
export const labels = [
  ["Café", "Cafe\u0301"],
  ["Café", "Cafe\u0301", "Pizza"],
  ["Café", "Café", "Pizza"],
  ["Café", "Pizza"],
  ["Cafe", "Café"],
  ["A", "Ａ"],
  ["Å", "A\u030a"],
  ["각", "각"],
  ["ΟΣ", "ος"],
  ["ΟΣ", "οσ"],
  ["İ", "i\u0307"],
  ["a\u0315\u0300", "à\u0315"],
  ["\ufeffA\u3000", "a"],
  ["a\u0085", "a"],
  [" x\t", "X"],
  ["x\ty", "y"],
  ["x\u2066", "y"],
  ["", "b"],
  ["🦀".repeat(28), "a"],
  ["🦀".repeat(29), "a"],
  ["e\u0301".repeat(56), "a"],
  ["e\u0301".repeat(57), "a"],
  ["İ".repeat(56), "a"],
  ["ß", "ss"],
  ["A", 42],
  Array.from({ length: 161 }, (_, i) => String(i)),
].map((choices) => ({ ...fixture, bestOf: 1, draws: [1], choices }));
