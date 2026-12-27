import assert from "node:assert/strict";
import test from "node:test";
import {
  recipes,
  parts,
  terms,
  forecast,
  checked,
  monthlyUsage,
  recipeAdvice,
  auditSummary,
} from "../src/lib/cloudflare-recipe.mjs";
const now = Date.parse(checked) + 1000;
test("select only required services and retain sourced reasons in the handoff", () => {
  assert.deepEqual(recipes.static[2], ["static"]);
  assert.deepEqual(recipes.guestbook[2], ["worker", "d1", "r2"]);
  assert.ok(recipes.queue[2].includes("queue"));
  assert.match(recipeAdvice("existing"), /simplify in place/);
  assert.equal(recipeAdvice("constructor"), "");
  for (const [key, [, , ids]] of Object.entries(recipes)) {
    const copy = recipeAdvice(key);
    for (const id of ids) {
      assert.ok(copy.includes(parts[id].url));
      assert.ok(copy.includes(parts[id].reason));
    }
    for (const term of terms) assert.ok(copy.includes(term.url));
    assert.ok(copy.includes(checked));
  }
  assert.equal(recipeAdvice("media-studio"), recipeAdvice("studio"));
  assert.doesNotMatch(recipeAdvice("studio"), /simultaneous moves/);
});
test("one Paid allowance covers the pair across all volume bands", () => {
  assert.equal(monthlyUsage(10e6, 30e6), 0);
  assert.equal(monthlyUsage(12e6, 60e6), 1.2);
  assert.match(forecast("composition", 2, 10, now), /\$0.80 \/ \$9.60/);
  assert.match(forecast("static", 2, 10, now), /adds \$0/);
  for (const values of [
    [-1, 10],
    [2, -1],
    [0, 10],
    [Infinity, 10],
    [1, 1.2],
    [1, 1001],
    [NaN, 2],
  ])
    assert.equal(forecast("queue", ...values, now), null);
  for (const key of ["existing", "invalid"])
    assert.equal(forecast(key, 2, 10, now), null);
  assert.equal(forecast("studio", 2, 10, now + 30 * 86400000), null);
});
const report = {
  account: "Private account",
  as_of: checked + "T00:00:00Z",
  gaps: {},
  billing_start: "2026-12-01",
  subscriptions: [
    {
      plan: "Workers Paid",
      price: 5,
      currency: "USD",
      period_start: "2026-12-01",
      period_end: "2027-01-01",
    },
  ],
  workers: [
    { scriptName: "first", cpu_ms: 10 },
    { scriptName: "second", cpu_ms: 15 },
  ],
  usage: {
    posted_usage_usd: "2.50",
    products: [{ usd: "2.50", through_exclusive: "2026-12-24" }],
  },
  policies: [{ action: "notification", enabled: true }],
};
test("owner snapshot never applies invented, expired or unseen credit", () => {
  for (const credits of [
    undefined,
    { amount: 1000 },
    { amount: 1000, expiry: "2022-03-01" },
  ]) {
    const summary = auditSummary({ ...report, credits }, now);
    assert.match(summary, /Posted usage \$2.50/);
    assert.match(summary, /25 ms across 2 scripts/);
    assert.match(summary, /No credit deducted/);
    assert.match(summary, /Enabled email alerts · 1/);
    assert.doesNotMatch(recipeAdvice("studio"), /Private account|Posted usage/);
  }
});
test("conflicting price, missing authority, stale and partial reports fail closed and can recover", () => {
  for (const input of [
    null,
    {},
    { ...report, gaps: { subscriptions: "HTTP 403" } },
    {
      ...report,
      subscriptions: [...report.subscriptions, ...report.subscriptions],
    },
    { ...report, subscriptions: [{ ...report.subscriptions[0], price: 0 }] },
    { ...report, usage: { ...report.usage, posted_usage_usd: "0" } },
    { ...report, workers: [] },
  ]) {
    assert.match(auditSummary(input, now), /headroom unknown/);
  }
  assert.match(auditSummary(report, now + 86400000), /headroom unknown/);
  assert.match(auditSummary(report, now), /Owner-provided snapshot/);
});
