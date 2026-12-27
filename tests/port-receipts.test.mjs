import test from "node:test";
import assert from "node:assert/strict";
import { audit } from "../benchmarks/port/receipts/index.mjs";
import { summarize } from "../benchmarks/port/receipts/summary.mjs";
import receipt from "../benchmarks/port/receipts/imported.json" with { type: "json" };
import article from "../benchmarks/port/receipts/summary.json" with { type: "json" };

test("offline replay keeps Port's 17 checks separate from inventory, import and four rejection controls", async () => {
  const result = await audit();
  assert.equal(new Set(result.map((c) => c.id)).size, 23);
  assert.equal(result.filter((c) => c.id.startsWith("reject-")).length, 4);
  for (const c of result) {
    assert.equal(c.status, "pass", c.id);
    assert.ok(c.name && c.detail);
  }
  assert.deepEqual(await audit(), result);
});

test("only pull-fleet loses a seat when both visible and hidden tests must pass", () => {
  assert.deepEqual(summarize(receipt), article);
  assert.equal(article.rows.length, 12);
  const altered = article.rows.filter((r) => r.strictPassed !== r.passed);
  assert.equal(altered.length, 1);
  const [r] = altered;
  assert.deepEqual(
    [
      r.slug,
      r.seats,
      r.passed,
      r.visiblePassed,
      r.hiddenPassed,
      r.strictPassed,
    ],
    ["pull-fleet", 10, 9, 9, 9, 8],
  );
  const single = article.rows.find((r) => r.passed === 0);
  assert.equal(single.projectedTotalUsdPerAccepted, null);
  assert.equal(article.winner.separateEscalationSeconds, 93.123);
  assert.equal(article.winner.containerSeconds, 37.239);
  assert.equal(article.unpricedTurns, 281);
});

test("shape proof files qualify upstream readiness rather than overwriting it", () => {
  assert.deepEqual(
    article.shapes.filter((s) => s.orderedSmoke).map((s) => s.slug),
    ["agent-room"],
  );
  assert.deepEqual(
    article.shapes.filter((s) => s.orderedSmoke === null).map((s) => s.slug),
    ["pull-fleet", "tiered-fleet", "tiered-pull-fleet"],
  );
  assert.equal(
    receipt.shapes.filter(
      (s) => s.smoke && s.smoke.steps[1].at < s.smoke.steps[0].at,
    ).length,
    22,
  );
  assert.equal(article.shapes.filter((s) => s.cost !== null).length, 6);
  assert.equal(
    article.shapes.find((s) => s.slug === "self-observe").stage,
    "outlined",
  );
  assert.equal(
    article.shapes.find((s) => s.slug === "isolate-agents").stage,
    "installable",
  );
  assert.equal(article.shapes.filter((s) => s.install === "planned").length, 9);
});

test("real check failures are visible even without the independent digest check", async () => {
  for (const [failure, change] of [
    ["container-per-thread-1", (x) => (x.summaries[0].passed = 0)],
    ["container-per-thread-10", (x) => delete x.runs[1].trials[0].hiddenPassed],
    [
      "tiered-fleet-1",
      (x) => (x.summaries[8].projectedTotalUsdPerAccepted = 0),
    ],
    ["isolate-agents-10", (x) => (x.runs[3].sweep.leftovers = 1)],
    ["inventory", (x) => (x.shapes[0].smoke.steps[0].ok = false)],
    ["overlap", (x) => (x.tiered.fullRecordSha256 = "changed")],
    ["tasks", (x) => (x.runs[1].trials[0].task = "wrong")],
    ["commands", (x) => x.runs.at(-1).fleetMetrics.containerCommands--],
    ["settlement", (x) => (x.runs.at(-1).fleetMetrics.reservedUsd = 1)],
    ["escalation", (x) => (x.escalation.errors = 1)],
  ]) {
    const input = structuredClone(receipt);
    change(input);
    const failed = (await audit(input))
      .filter((c) => c.status === "fail")
      .map((c) => c.id);
    assert.ok(failed.includes(failure), failure);
    assert.ok(failed.includes("pin"));
  }
});
