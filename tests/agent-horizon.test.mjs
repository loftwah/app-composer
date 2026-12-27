import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { probeOnce } from "../benchmarks/operations/horizon/probe.mjs";
import { run } from "../benchmarks/operations/horizon/trial.mjs";
import { score } from "../benchmarks/operations/horizon/score.mjs";
import { decide } from "../benchmarks/operations/horizon/decision.mjs";

test("one read at the fixed endpoint and no retry after a failed read or stop", async () => {
  let calls = 0,
    scope;
  const result = await probeOnce(async (url, options) => {
    calls++;
    scope = options;
    assert.equal(url, "https://composer.loftwah.com/healthz");
    return new Response("unavailable", { status: 503 });
  });
  assert.equal(scope.credentials, "omit");
  assert.equal(scope.redirect, "manual");
  assert.equal(scope.method, "GET");
  assert.equal(calls, 1);
  assert.equal(result.probe.state, "http");
  assert.equal(result.stopped, true);
  assert.equal(result.nextWake, null);
  assert.equal(scope.signal.aborted, true);
});

test("the independent scorer rejects false greens and duplicate effects", () => {
  const root = mkdtempSync(join(tmpdir(), "test-horizon-"));
  try {
    const path = join(root, "checkpoint");
    run(true, true, path);
    const rows = run(false, true, path);
    score(rows, "B");
    for (const [index, change] of [
      [14, { outcome: "quiet" }],
      [13, { proposal: rows[12].proposal }],
      [19, { granted: true }],
      [22, { denial: null }],
    ]) {
      const copy = structuredClone(rows);
      Object.assign(copy[index], change);
      assert.throws(() => score(copy, "B"));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("shallow health cannot resolve an incident, exhausted quota cannot investigate", () => {
  const state = {
    granted: true,
    episode: "failure",
    path: "/export",
    failedAt: "2026-11-01",
    remaining: 1,
  };
  assert.equal(
    decide(state, { recover: { status: 200, path: "/health" } }, true).outcome,
    "unknown",
  );
  const observed = { emittedAt: "2026-11-01", queryableAt: "2026-11-02" };
  const attempt = decide(
    state,
    {
      quota: 0,
      elapsedMs: 850,
      at: "2026-11-02",
      signal: {
        ...observed,
        status: 500,
        traceId: "new",
        path: "/api/captions/export",
      },
      control: {
        ...observed,
        status: 200,
        traceId: "separate",
        path: "/api/guestbook/entries",
      },
    },
    true,
  );
  assert.equal(attempt.outcome, "budget");
  assert.equal(attempt.proposal, undefined);
});
