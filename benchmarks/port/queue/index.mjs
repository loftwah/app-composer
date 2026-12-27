import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cancel,
  claim,
  queue,
  reconcile,
  settle,
  submit,
  trial,
  workload,
} from "./model.mjs";

const seeds = [1469, 1470, 1471];
const strip = ({ receipts, ...metrics }) => metrics;
export function report() {
  const queueTrials = [];
  const fleet = [];
  for (const seed of seeds) {
    const jobs = workload(seed, 10);
    for (const [name, width, weighted, retries] of [
      ["unbounded", 10, false, 0],
      ["bounded", 2, false, 0],
      ["weighted", 2, true, 0],
      ["weighted-retry", 2, true, 1],
    ])
      queueTrials.push({
        seed,
        name,
        ...trial(jobs, { width, weighted, retries, cold: true }),
      });
    for (const seats of [1, 2, 10])
      for (const width of [2, 3])
        for (const retries of [0, 1])
          for (const cold of [false, true]) {
            const metrics = trial(jobs.slice(0, seats), {
              width,
              retries,
              cold,
            });
            const expected = jobs
              .slice(0, seats)
              .map((j) =>
                j.attempts
                  .slice(0, retries + 1)
                  .findIndex((a) => a.outcome === "passed"),
              );
            assert.equal(metrics.passed, expected.filter((i) => i >= 0).length);
            assert.ok(metrics.peakWidth <= width);
            for (const [index, job] of jobs.slice(0, seats).entries()) {
              const results = metrics.receipts.filter(
                (r) => r.id === job.id && r.tenant === job.tenant,
              );
              const count =
                expected[index] === -1 ? retries + 1 : expected[index] + 1;
              assert.deepEqual(
                results.map((r) => [r.outcome, r.cost]),
                job.attempts.slice(0, count).map((a) => [a.outcome, a.cost]),
              );
            }
            fleet.push({ seed, seats, width, retries, cold, ...metrics });
          }
  }
  const summary = {
    schema: "port-dry-run/1",
    seeds,
    units: "simulated ticks and credits",
    providerCalls: 0,
    queue: queueTrials.filter((q) => q.seed === 1469).map(strip),
    fleetRuns: fleet.length,
    tenSeat: fleet
      .filter((t) => t.seed === 1469 && t.seats === 10)
      .map(strip)
      .map(({ seed, seats, ...cell }) => cell),
  };
  return { summary, queueTrials, fleet };
}

const one = { tenant: "east", id: "1" };
const two = { tenant: "west", id: "1" };

function isolation() {
  const q = queue();
  assert.ok(submit(q, one) && submit(q, two));
  assert.equal(submit(q, one), false);
  const a = claim(q, 0),
    b = claim(q, 0);
  assert.equal(settle(q, { ...a, tenant: b.tenant }, 1, 4, "passed"), false);
  assert.equal(cancel(q, { ...a, tenant: "north" }), false);
  assert.equal(submit(q, one), false);
  assert.ok(cancel(q, two));
  assert.equal(q.held, 20);
  assert.ok(settle(q, a, 1, 4, "passed"));
  assert.equal(settle(q, a, 2, 4, "passed"), false);
  assert.equal(submit(q, one), false);
  assert.ok(settle(q, b, 3, 3, "retry"));
  assert.deepEqual(reconcile(q, [one, two]), {
    passed: 1,
    cancelled: 1,
    failed: 0,
    refused: 0,
  });
  assert.equal(q.spent, 7);
}
function budget() {
  const q = queue({ cap: 15 });
  submit(q, one);
  submit(q, two);
  assert.ok(cancel(q, two));
  const a = claim(q, 0);
  assert.throws(() => settle(q, a, 1, 11, "retry"), /outside reservation/);
  assert.equal(q.held, 10);
  assert.ok(settle(q, a, 1, 6, "retry"));
  assert.equal(claim(q, 2), null);
  assert.equal(reconcile(q, [one, two]).refused, 1);
  assert.equal(q.spent, 6);
  // A terminal-only ledger cannot account for the failed attempt.
  const broken = structuredClone(q);
  broken.spent = 0;
  assert.throws(() => reconcile(broken, [one, two]), assert.AssertionError);
  broken.spent = q.spent;
  broken.receipts.push({ ...broken.receipts[0] });
  assert.throws(() => reconcile(broken, [one, two]), assert.AssertionError);
}
function ageing() {
  const q = queue({ width: 1 });
  const jobs = [one];
  submit(q, one);
  for (let at = 0; at < 6; at++) {
    const fresh = { tenant: "east", id: "new" + at, weight: 20 };
    jobs.push(fresh);
    submit(q, fresh, at);
    const task = claim(q, at);
    assert.equal(task.id === "1", at === 4);
    settle(q, task, at + 1, 1, "passed");
  }
  settle(q, claim(q, 6), 7, 1, "passed");
  assert.equal(reconcile(q, jobs).passed, 7);
}

function restart() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "port-queue-")));
  try {
    for (const phase of ["save", "recover"]) {
      const child = spawnSync(
        process.execPath,
        [
          "--permission",
          "--allow-fs-read=" + import.meta.dirname,
          "--allow-fs-read=" + dir,
          "--allow-fs-write=" + dir,
          join(import.meta.dirname, "restart.mjs"),
          join(dir, "checkpoint.sqlite"),
          phase,
        ],
        { env: {}, encoding: "utf8", timeout: 3000 },
      );
      assert.equal(
        child.status,
        0,
        "Checkpoint process failed during " + phase,
      );
      if (phase === "recover")
        assert.deepEqual(JSON.parse(child.stdout), {
          jobs: 2,
          attempts: 4,
          held: 0,
          credits: 19,
        });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function audit() {
  const checks = [
    [
      "port-queue-isolation",
      "Duplicate and cross-tenant delivery",
      isolation,
      "Two tenant keys, one cancelled, seven credits charged.",
    ],
    [
      "port-queue-budget",
      "Retry admission and cost reconciliation",
      budget,
      "Six of fifteen credits spent. A ten-credit retry was refused. Corrupt receipts failed.",
    ],
    [
      "port-queue-age",
      "Priority under continuing arrivals",
      ageing,
      "The oldest low-priority job got the fifth slot.",
    ],
    [
      "port-queue-restart",
      "SQLite checkpoint across two processes",
      restart,
      "A lost lease cost its full reserve. Two jobs finished after four attempts with zero held.",
    ],
    [
      "port-fleet-dry",
      "Matched fleet dry runs",
      () => {
        const actual = report();
        assert.equal(actual.fleet.length, 72);
        assert.equal(actual.queueTrials.length, 12);
        assert.deepEqual(
          actual.summary,
          JSON.parse(
            readFileSync(new URL("summary.json", import.meta.url), "utf8"),
          ),
        );
      },
      "Twelve queue trials and 72 fleet simulations reconciled. No provider calls.",
    ],
  ];
  return checks.map(([id, name, run, detail]) => {
    try {
      run();
      return { id, name, status: "pass", detail };
    } catch {
      return {
        id,
        name,
        status: "fail",
        detail: "Check failed. Run tests/port-queue.test.mjs locally.",
      };
    }
  });
}
if (import.meta.main) {
  const result = report();
  console.log(
    JSON.stringify(
      process.argv.includes("--receipts") ? result : result.summary,
      null,
      2,
    ),
  );
}
