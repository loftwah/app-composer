import test from "node:test";
import assert from "node:assert/strict";
import { releaseTimingReport } from "../src/lib/benchmark-release-timing.ts";
import { compareLocalBenchmarkChecks as compare } from "../src/lib/benchmark-local-compare.ts";
import { parseLocalBenchmarkResult as parse } from "../src/lib/benchmark-local-result.ts";
import {
  readSavedLocalBenchmark,
  saveLocalBenchmark,
} from "../src/lib/benchmark-local-retention.ts";

const receipt = {
  schema: "release-timing/v1",
  version: 1,
  project: "app-composer",
  repo: "loftwah/app-composer",
  kind: "worker-production",
  runId: "sample-123",
  sha: "a".repeat(40),
  status: "passed",
  startedAt: "2026-01-01T00:01:00Z",
  endedAt: "2026-01-01T00:02:10.010Z",
  totalMs: 70000,
  limitMs: 120000,
  stages: [{ name: "private path", durationMs: 69999 }],
  notes: {
    firstEditAt: "2026-01-01T00:00:00Z",
    firstEditToGuardStartMs: 60000,
    firstEditToLiveIdentityMs: 130000,
    liveRevision: "a".repeat(40),
    context: "private note",
  },
};
const read = (changes = {}) =>
  parse(releaseTimingReport({ ...receipt, ...changes }));

test("separate the first edit, final guard and failed attempts", () => {
  const ok = read();
  assert.deepEqual(
    ok.suites[0].checks.map((c) => c.status),
    ["pass", "pass", "fail"],
  );
  assert(!JSON.stringify(ok).includes("private"));
  const failed = read({
    status: "failed",
    failure: "private failure",
    notes: {},
  });
  assert(!JSON.stringify(failed).includes("private"));
  assert.deepEqual(
    failed.suites[0].checks.map((c) => c.status),
    ["fail", "blocked", "blocked"],
  );
  assert.equal(compare(ok, failed).length, 3);
  assert.equal(compare(ok, read({ limitMs: 90000 })), null);
  assert.equal(
    compare(ok, read({ limitMs: 70000, status: "over-budget" })),
    null,
  );
});

test("reject running, mismatched and implausible receipt measurements", () => {
  for (const patch of [
    { status: "running" },
    { status: "over-budget" },
    { kind: "preview" },
    { project: "other" },
    { totalMs: 4000 },
    { totalMs: 71000 },
    { limitMs: 70000 },
    { notes: {} },
    { endedAt: "2026-01-01T00:02:10.021Z" },
    { notes: { ...receipt.notes, firstEditToLiveIdentityMs: 70000 } },
    { notes: { ...receipt.notes, firstEditToGuardStartMs: 100 } },
    { liveRevision: "b".repeat(40) },
    { stages: [{ durationMs: 90000 }] },
  ])
    assert.throws(() => read(patch));
});

test("same statuses can hide evidence changes, and module identities must match", async () => {
  const a = read(),
    b = read();
  a.suites[0].durationMs = 0;
  a.suites[0].checks[0].module = "first";
  assert.equal(compare(a, b), null);
  b.suites[0].checks[0].module = "first";
  b.suites[0].checks[0].detail = "new measurement";
  assert.equal(compare(a, b)[0].detail, "new measurement");
  b.suites[0].checks.reverse();
  assert.equal(compare(a, b).length, 1);
  b.suites[0].checks.push(b.suites[0].checks[0]);
  assert.equal(compare(a, b), null);
  let data;
  const storage = { getItem: () => data, setItem: (_, v) => (data = v) };
  saveLocalBenchmark(storage, a);
  assert.deepEqual(await readSavedLocalBenchmark(storage), a);
});

test("portable receipt survives a local reopen without changing the private save payload", async () => {
  const { readPortableBenchmark, canonicalBenchmarkReport, benchmarkReportHash } = await import("../src/lib/benchmark-local-result.ts");
  const report = canonicalBenchmarkReport(read());
  const receipt = {
    verification: "owner-imported", id: "12345678-1234-4234-8234-123456789abc",
    importedAt: "2026-10-09T12:00:00.000Z", sha256: await benchmarkReportHash(JSON.stringify(report)),
  };
  const file = { ...report, privateRun: receipt };
  const opened = await readPortableBenchmark(file);
  assert.deepEqual(opened.privateRun, receipt);
  assert.deepEqual(canonicalBenchmarkReport(opened), report);
  let data;
  const storage = { getItem: () => data, setItem: (_, v) => (data = v) };
  saveLocalBenchmark(storage, opened);
  assert.deepEqual(await readSavedLocalBenchmark(storage), opened);
  for (const change of [{ verification: "verified" }, { sha256: "0".repeat(64) }, { id: "wrong" }]) {
    await assert.rejects(readPortableBenchmark({ ...report, privateRun: { ...receipt, ...change } }));
  }
  const stale = JSON.parse(data);
  stale.suites[0].checks[0].detail += "changed";
  data = JSON.stringify(stale);
  await assert.rejects(readSavedLocalBenchmark(storage));
});
