import test from "node:test";
import assert from "node:assert/strict";
import { audit, report } from "../benchmarks/port/queue/index.mjs";
import {
  queue,
  claim,
  submit,
  settle,
  reconcile,
  workload,
} from "../benchmarks/port/queue/model.mjs";

test("queue and fleet controls include recovery from a different process", async () => {
  const checks = await audit();
  assert.equal(checks.length, 5);
  for (const check of checks) assert.equal(check.status, "pass", check.name);
});

test("same-seed outcomes and all attempt charges match across widths and starts", () => {
  const { summary, queueTrials, fleet } = report();
  assert.deepEqual(report().summary, summary);
  assert.equal(summary.tenSeat.length, 8);
  for (const cell of summary.tenSeat)
    assert.equal(cell.passed + cell.failed, 10);
  assert.equal(queueTrials.length, 12);
  assert.equal(fleet.length, 72);
  for (const seed of [1469, 1470, 1471]) {
    const jobs = workload(seed, 10);
    for (const seats of [1, 2, 10])
      for (const retries of [0, 1]) {
        const matched = fleet.filter(
          (r) => r.seed === seed && r.seats === seats && r.retries === retries,
        );
        assert.equal(matched.length, 4);
        const costs = jobs
          .slice(0, seats)
          .flatMap((j) =>
            j.attempts
              .slice(0, j.attempts[0].outcome === "passed" ? 1 : 1 + retries)
              .map((a) => a.cost),
          );
        for (const row of matched) {
          assert.equal(
            row.credits,
            costs.reduce((a, b) => a + b, 0),
          );
          assert.equal(row.attempts, costs.length);
          assert.equal(
            row.passed,
            retries ? Math.min(9, seats) : seats === 10 ? 7 : seats - 1,
          );
          assert.equal(row.creditsPerPass === null, row.passed === 0);
          assert.ok(row.p50 <= row.p95 && row.p95 <= row.makespan);
          assert.equal(row.peakWidth, Math.min(row.width, seats));
        }
      }
  }
});

test("a released reservation admits a retry, but a prior completion cannot settle it", () => {
  const q = queue({ cap: 15 });
  const jobs = workload(1469, 2);
  for (const job of jobs) submit(q, job);
  const lease = claim(q, 0);
  assert.equal(claim(q, 0), null);
  assert.equal(settle(q, lease, 1, 5, "retry"), true);
  const next = claim(q, 1);
  assert.equal(q.held + q.spent, 15);
  assert.equal(settle(q, lease, 2, 1, "passed"), false);
  assert.equal(settle(q, next, 2, 1, "passed"), true);
  assert.equal(claim(q, 2), null);
  assert.deepEqual(reconcile(q, jobs), {
    passed: 1,
    failed: 0,
    cancelled: 0,
    refused: 1,
  });
});

test("a stale token cannot complete a new attempt with the same job name", () => {
  const q = queue();
  const [job] = workload(1469, 1);
  submit(q, job);
  const original = claim(q, 0);
  assert.ok(settle(q, original, 1, 3, "retry"));
  const next = claim(q, 1);
  assert.equal(settle(q, original, 2, 2, "passed"), false);
  assert.equal(q.spent, 3);
  assert.equal(q.held, 10);
  assert.ok(settle(q, next, 3, 2, "passed"));
  assert.equal(reconcile(q, [job]).passed, 1);
  q.jobs[0].state = "waiting";
  assert.throws(() => reconcile(q, [job]), assert.AssertionError);
});
