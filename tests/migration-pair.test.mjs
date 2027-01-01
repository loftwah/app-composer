import test from "node:test";
import assert from "node:assert/strict";
import {
  compareRoute,
  timings,
  safeguards,
} from "../src/lib/migration-pair.mjs";
const source = "100 300\n120 310\n90 250";
const base = {
  source,
  candidate: source,
  first: 130,
  total: 320,
  checks: Object.fromEntries(safeguards.map(([id]) => [id, "yes"])),
};
test("nearest rank for a cold outlier and a long run", () => {
  assert.deepEqual(timings(source).first, { p50: 100, p95: 120, max: 120 });
  assert.deepEqual(
    timings(Array.from({ length: 100 }, (_, i) => i + 1 + ",110").join("\n"))
      .first,
    { p50: 50, p95: 95, max: 100 },
  );
  for (const bad of [
    "1",
    "0 2",
    "100 10",
    "1 NaN",
    "-2 4",
    "1 2 3",
    "1e9 2",
    "1 2\n".repeat(1001),
  ])
    assert.throws(() => timings(bad));
});
test("refuse unpaired measurements and missing or inconsistent budgets", () => {
  assert.deepEqual(compareRoute(base).reasons, []);
  for (const diff of [
    { first: "" },
    { total: 0 },
    { total: 50 },
    { candidate: "" },
    { candidate: "1 2" },
    { source: "a b" },
    { source: "1 2\n1 2", candidate: "1 2\n1 2" },
  ])
    assert(compareRoute({ ...base, ...diff }).reasons.length);
});
test("even matching times cannot excuse a leak, stale withdrawal or missing recovery", () => {
  for (const [id] of safeguards)
    for (const value of ["no", "", "yes please", undefined])
      assert.equal(
        compareRoute({ ...base, checks: { ...base.checks, [id]: value } })
          .reasons.length,
        1,
      );
});
test("catch a slow cold response and regressions inside a generous budget", () => {
  const candidate = "90 250\n100 300\n920 1200";
  assert.equal(compareRoute({ ...base, candidate }).reasons.length, 4);
  assert.equal(
    compareRoute({ ...base, candidate, first: 1500, total: 1800 }).reasons
      .length,
    2,
  );
});
test("a faster tail cannot hide slower typical responses", () => {
  const source = "10 20\n12 24\n150 200";
  for (const [candidate, label] of [
    ["15 20\n18 24\n125 180", "First byte"],
    ["10 30\n12 34\n125 180", "Total time"],
  ]) {
    const { reasons } = compareRoute({ ...base, source, candidate });
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], new RegExp(label + ".*median"));
  }
  const candidate = "100 120\n105 125\n150 200";
  const { reasons } = compareRoute({ ...base, source, candidate, first: 160 });
  assert.equal(reasons.length, 2);
  assert(reasons.every((reason) => reason.includes("median")));
});

test("empty spreadsheet columns cannot produce a passing comparison", () => {
  for (const row of [
    "100,,300",
    "100, ,300",
    "100\t\t300",
    "\t100\t300",
    "100\t300\t",
  ]) {
    const candidate = source.replace("100 300", row);
    const result = compareRoute({ ...base, candidate });
    assert.equal(result.em, null);
    assert.match(result.reasons[0], /EmDash .*line 1/);
  }
  for (const row of ["100, 300", "100  300", "100\t300"]) {
    assert.deepEqual(timings(row), timings("100 300"));
  }
});
