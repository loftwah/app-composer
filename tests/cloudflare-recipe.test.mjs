import assert from "node:assert/strict";
import test from "node:test";
import {
  recipes,
  parts,
  terms,
  forecast,
  checked,
  monthlyUsage,
  ownershipRange,
  exampleInputs,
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
test("first-month labour, specialist costs and exit are charged once while support and ongoing costs repeat", () => {
  const edited = {
    ...exampleInputs,
    plans: "5",
    licences: "8",
    specialist: "120",
    exit: "50",
  };
  const { ranges, summary, inputs } = ownershipRange(
    "studio",
    2,
    10,
    edited,
    now,
  );
  assert.match(inputs, /Monthly support and updates \(hours\) · 1/);
  assert.match(summary, /Setup once \$720.00/);
  for (const [index, scale] of [0.5, 1, 2].entries()) {
    const monthly = 60 + 8 + (30 + 5 + 2) * scale + 0.8 * scale;
    const row = ranges[index];
    assert.equal(row.first, 720 + monthly);
    assert.equal(row.annual, 720 + 12 * monthly + 50);
    assert.equal(row.total, row.annual + 60);
  }
});
test("the shared allowance still applies once in annual totals, without pricing unknowns as zero", () => {
  const zero = Object.fromEntries(
    Object.keys(exampleInputs).map((key) => [key, "0"]),
  );
  assert.equal(
    ownershipRange("static", NaN, NaN, zero, now).ranges[1].annual,
    0,
  );
  assert.match(
    ownershipRange("guestbook", 2, 8, zero, now).summary,
    /Base · \$0.20 \/ \$2.40/,
  );
  assert.match(ownershipRange("existing", 2, 8, zero, now).summary, /unknown/);
  assert.match(
    ownershipRange("ai", 2, 8, zero, now + 31 * 86400000).summary,
    /unknown/,
  );
  for (const migration of [
    "",
    "0.001",
    "  ",
    "NaN",
    "-1",
    "invalid",
    null,
    undefined,
    "1000001",
  ]) {
    const result = ownershipRange(
      "queue",
      2,
      8,
      { ...exampleInputs, migration },
      now,
    );
    assert.match(result.summary, /unknown.*Migration/);
    assert.deepEqual(result.ranges, []);
  }
  assert.equal(
    ownershipRange("queue", 2, 8, exampleInputs, now).ranges.length,
    3,
  );
});
test("the agent checks identity and reconciles lost replies before billing or deployment", () => {
  const copy = recipeAdvice("guestbook");
  assert.match(copy, /Compare D1 database IDs/);
  assert.match(copy, /check for the original proposal before retrying/);
  assert.match(copy, /payer, account, plan, recurring charge and estimated usage/);
  assert.match(copy, /reconcile the subscription before retrying/);
  assert.match(copy, /No purchases, deployment or plan changes authorised/);
});
