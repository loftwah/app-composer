import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hash } from "node:crypto";
import { fixture, request } from "../benchmarks/code-mode/handoff-fixture.mjs";
import data from "../benchmarks/code-mode/handoff-receipt.json" with { type: "json" };
import edit from "../benchmarks/code-mode/edit-attempt.json" with { type: "json" };
const { plan } = data;
const expected = {
  ...request(plan.apps[1]),
  from: plan.expected[1],
  to: plan.expected[0],
};
async function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "two-previews-"));
  const f = await fixture(join(root, "preview.sqlite"));
  t.after(() => {
    f.close();
    rmSync(root, { recursive: true, force: true });
  });
  return f;
}
test("the published handoff trace is bound to the exact harness and contains only scoped results", () => {
  for (const [file, digest] of Object.entries(data.hashes))
    assert.equal(
      hash("sha256", readFileSync("benchmarks/code-mode/" + file)),
      digest,
    );
  assert.deepEqual(
    data.runs.map((r) => r.mode),
    ["mcp", "program", "snippet", "snippet", "program", "mcp"],
  );
  assert.equal(data.tokens, null);
  assert.equal(data.providerWrites, 0);
  for (const run of data.runs) {
    assert.equal(run.outer, run.mode === "mcp" ? 3 : 1);
    assert.equal(run.approvals, 2);
    assert.deepEqual(
      run.nested.map((s) => s.result),
      ["feed-v2", "feed-v1", "submitted"],
    );
    assert.deepEqual(run.handoff.afterReplay, [1, 1, 1]);
    assert.deepEqual(run.handoff.afterLoss, run.handoff.afterReplay);
    assert.equal(run.handoff.execution, "not-performed");
    assert(run.elapsedMs >= run.proposalMs && run.proposalMs >= run.pauseMs);
  }
  assert.equal(Object.keys(data.controls).length, 12);
  assert(Object.values(data.controls).every((v) => v === true));
  assert.doesNotMatch(
    JSON.stringify(data),
    /ec_agent_|\/Users\/|\.sqlite|CODEMODE_CANARY/,
  );
});
test("two independent scoped reads lead to one handoff after an interrupted reply", async (t) => {
  const f = await setup(t);
  const [a, b] = await Promise.all(
    plan.apps.map((app) => f.handle("inspect", request(app))),
  );
  assert.notEqual(a.feed, b.feed);
  assert.deepEqual(
    [a, b].map((e) => e.source),
    data.runs[0].handoff.links,
  );
  assert(!JSON.stringify([a, b]).includes("publish"));
  assert.equal((await f.handle("propose", expected)).error, "denied");
  f.approve();
  assert.equal(
    (await f.handle("propose", { ...expected, to: "feed-v9" })).error,
    "denied",
  );
  const both = await Promise.all([
    f.handle("propose", expected),
    f.handle("propose", expected),
  ]);
  assert.deepEqual(both, [{ status: "submitted" }, { error: "pending" }]);
  assert.deepEqual(await f.finish(), data.runs[0].handoff);
});
test("a paused request cannot outlive either app scope", async (t) => {
  for (const app of plan.apps) {
    const f = await setup(t);
    for (const name of plan.apps) await f.handle("inspect", request(name));
    await f.revoke(app);
    f.approve();
    assert.equal((await f.handle("propose", expected)).error, "denied");
    assert.deepEqual(f.counts(), [0, 0, 0]);
  }
});
test("invalid requests, expiry and call limits cannot silently change the target", async (t) => {
  const f = await setup(t);
  for (const bad of [
    { app: "unrelated", environment: "preview-trail" },
    { ...request("trail-notes"), environment: "production" },
    null,
    { ...request("map-cards"), operation: "write" },
  ])
    assert((await f.handle("inspect", bad)).error);
  f.expire();
  for (const app of plan.apps)
    assert.equal((await f.handle("inspect", request(app))).error, "denied");
  for (let i = 0; i < 3; i++) assert((await f.handle("external", {})).error);
  assert.equal(f.trace.length, 8);
  assert.equal(
    (await f.handle("inspect", request("map-cards"))).error,
    "budget",
  );
  assert.deepEqual(f.counts(), [0, 0, 0]);
});
test("the edit arm retains zero returned steps and no manufactured native observation", () => {
  assert.equal(hash("sha256", edit.prompt), edit.promptHash);
  assert.equal(
    hash("sha256", readFileSync("benchmarks/code-mode/edit-fixture.mjs")),
    edit.fixtureHash,
  );
  assert.equal(edit.trials.length, 1);
  assert.equal(edit.trials[0].mode, "direct");
  assert.equal(edit.trials[0].errors, 1);
  for (const key of ["steps", "tools", "nested"])
    assert.deepEqual(edit.trials[0][key], []);
});
