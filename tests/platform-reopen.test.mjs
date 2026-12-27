import test from "node:test";
import assert from "node:assert/strict";
import { platformPlan } from "../src/lib/platform-contract.ts";
import { inspectStoredPlatformPlan } from "../src/plugins/platform/stored-plan.ts";

test("a real team plan survives reopening without accepting a remote runner", () => {
  const request = {
    version: 1,
    name: "Fictional café",
    recipe: "guestbook",
    environment: "preview",
    dataClass: "synthetic",
    location: "provider-default",
    quota: "small",
    contributions: "closed",
  };
  const plan = JSON.parse(
    JSON.stringify(
      platformPlan(request, null, {
        account: "fictional",
        environment: "preview",
        url: "https://example.invalid",
      }),
    ),
  );
  const reopen = () => inspectStoredPlatformPlan(plan, request);
  assert.equal(reopen().kind, "current");
  delete plan.spec.delivery;
  assert.equal(reopen().kind, "current");
  for (const delivery of [
    { profile: "local", runner: "remote" },
    { profile: "remote", runner: "" },
    { profile: "local", runner: "", extra: true },
  ]) {
    plan.spec.delivery = delivery;
    assert.throws(reopen);
  }
});
