import test from "node:test";
import assert from "node:assert/strict";
import { qualityReceipt } from "../src/lib/benchmark-quality.ts";
import { compareLocalBenchmarkChecks as compare } from "../src/lib/benchmark-local-compare.ts";
import { parseLocalBenchmarkResult as parse } from "../src/lib/benchmark-local-result.ts";

const take = (c) => ({
  name: "private.mp4",
  sha: c.repeat(64),
  elapsed: "2 min",
  cost: "",
});
const a = take("a"),
  b = take("b");
const rows = [Array(8).fill(0), Array(8).fill(4)];
const review = (pair, choice = "First", scores = rows) =>
  parse(
    qualityReceipt(
      pair,
      scores,
      choice,
      "Tie",
      "unknown",
      "Show the save step",
    ),
  );
test("The same viewer pick survives reversed presentation and blank scores", () => {
  const left = review([a, b]),
    right = review([b, a], "Second", rows.toReversed());
  assert.equal(left.totals.blocked, 1);
  const json = JSON.stringify(left);
  assert.doesNotMatch(json, /private.mp4/);
  assert.match(json, /unrated/);
  assert.match(json, /Cost unknown/);
  assert.equal(compare(left, right).length, 2);
  assert.equal(compare(left, review([a, take("c")])), null);
});
test("A review rejects duplicates, unknown choices and malformed scores", () => {
  assert.throws(() => review([a, a]));
  assert.throws(() => review([a, b], "Maybe"));
  assert.throws(() => review([a, b], "Tie", [rows[0], Array(8).fill(6)]));
});

import { drift } from "../benchmarks/creative-production/protected-region.mjs";
test("A short brightness change is located in absolute frame numbers", () => {
  assert.deepEqual(drift([30, 30, 30], [30, 11, 30], 148), {
    frames: 3,
    first: 148,
    peak: 19,
    worstFrame: 149,
  });
  assert.throws(() => drift([30, 30], [30], 0));
});
