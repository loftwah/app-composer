// Local comparison only. No provider client or live subscription action.
import assert from "node:assert/strict";
import { recipeAdvice } from "../../../src/lib/cloudflare-recipe.mjs";
import { hash } from "node:crypto";

import { readFileSync } from "node:fs";
const schema = readFileSync(
  new URL("subscription-schema.json", import.meta.url),
  "utf8",
);
assert.equal(
  hash("sha256", schema),
  "09b1415b05eca8e2b60db96f3ec136b1cc14ddfa307ac0350de9a9e7762eb84b",
);
const cases = [
  ["free", "hello", "Workers Free", "none", "static site"],
  ["uploads", "guestbook", "R2", "monthly usage", "1 GB-month"],
  [
    "compute",
    "queue",
    "Workers Paid",
    "monthly plus usage",
    "200,000 dynamic requests per day",
  ],
];
const runs = [];
for (const [id, recipe, plan, recurrence, estimate] of cases) {
  for (const assisted of [false, true]) {
    const started = performance.now();
    const text = schema + (assisted ? recipeAdvice(recipe) : "");
    const review = {
      account: "fixture",
      payer: "Taylor",
      plan,
      recurrence,
      estimate,
    };
    const digest = hash("sha256", JSON.stringify(review));
    const retained = new Map();
    function submit({ account, approval, elicitation, timeout }) {
      if (account !== review.account) return "wrong account";
      if (id === "free") return "existing free plan";
      if (!elicitation) return "dashboard review";
      if (approval === "decline") return "denied";
      if (approval !== digest) return "stale";
      if (retained.has(digest)) return "already reviewed";
      retained.set(digest, review);
      return timeout ? "lost reply" : "reviewed";
    }
    const request = {
      account: review.account,
      approval: digest,
      elicitation: true,
    };
    assert.equal(submit({ ...request, account: "other" }), "wrong account");
    if (id === "free") assert.equal(submit(request), "existing free plan");
    else {
      assert.equal(submit({ ...request, approval: "decline" }), "denied");
      assert.equal(submit({ ...request, approval: "old" }), "stale");
      assert.equal(
        submit({ ...request, elicitation: false }),
        "dashboard review",
      );
      assert.equal(retained.size, 0);
      assert.equal(submit({ ...request, timeout: true }), "lost reply");
      assert.deepEqual(retained.get(digest), review);
      assert.equal(submit(request), "already reviewed");
    }
    assert.equal(retained.size, Number(id !== "free"));
    const prompts = [
      "payer",
      "account",
      "plan",
      "recurring charge",
      "estimated usage",
    ].filter((field) => text.includes(field));
    if (assisted) assert.equal(prompts.length, 5);
    runs.push({
      id,
      assisted,
      review,
      prompts,
      records: retained.size,
      ms: performance.now() - started,
    });
  }
}
console.log(
  JSON.stringify(
    {
      routes: "simulated review with and without recipe handoff",
      onboardingMinutes: null,
      providerWrites: 0,
      runs,
    },
    null,
    2,
  ),
);
