import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { pauseWatchCi, pollWatchCi, watchCiKey } from "../src/lib/watch-ci.ts";

const target = {
  workspace: "lesson",
  repository: "lab/linkarooie",
  ref: "counter",
  workflow: "check.yml",
  name: "tenant-counts",
};
const [good, bad, fixed] = [
  "6f718e4db5edb4f496f053c01a49b9951da1fe2b",
  "528decf424623d0dd4ba0139064fcd6b0f0bc74f",
  "f12f7b273f52371ed27fec4ca32a6de30956934f",
];
const assertion = "FAIL Fern: 2 (expected 2) · Moss: 0 (expected 1)";
const fail = {
  ...target,
  head: bad,
  sha: bad,
  status: "fail",
  step: 2,
  run: 102,
  attempt: 1,
};
const pass = {
  ...target,
  head: good,
  sha: good,
  status: "pass",
  run: 101,
  attempt: 1,
};
const repair = { ...pass, sha: fixed, head: fixed, run: 103, successorOf: bad };

function fixture(t, loseReply = false) {
  const dir = mkdtempSync(join(tmpdir(), "watch-ci-"));
  const file = join(dir, "watch.db");
  let db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true });
  });
  db.exec(
    "CREATE TABLE watch (id TEXT PRIMARY KEY, rev INTEGER, body TEXT); CREATE TABLE inbox(id TEXT PRIMARY KEY, request TEXT)",
  );
  const store = {
    async load(id) {
      return JSON.parse(
        db.prepare("SELECT body FROM watch WHERE id=?").get(id)?.body ?? "null",
      );
    },
    async compareAndSwap(key, rev, next) {
      const body = JSON.stringify(next);
      const changed =
        rev === 0
          ? db
              .prepare("INSERT OR IGNORE INTO watch VALUES (?,?,?)")
              .run(key, next.revision, body)
          : db
              .prepare("UPDATE watch SET rev=?,body=? WHERE id=? AND rev=?")
              .run(next.revision, body, key, rev);
      return changed.changes === 1;
    },
  };
  const calls = { status: 0, excerpt: 0, send: 0 };
  let now = 0;
  function poll(job, options = {}) {
    now += 300000;
    return pollWatchCi(
      target,
      store,
      {
        async readStatus() {
          calls.status++;
          return job;
        },
        async readExcerpt(_job, limit) {
          calls.excerpt++;
          assert.equal(limit, 8192);
          return assertion;
        },
        async sendOnce(key, request) {
          calls.send++;
          db.prepare("INSERT OR IGNORE INTO inbox VALUES (?,?)").run(
            key,
            JSON.stringify(request),
          );
          if (loseReply) {
            loseReply = false;
            throw Error("lost reply");
          }
          return "accepted";
        },
        ...options,
      },
      now,
    );
  }
  return {
    poll,
    store,
    calls,
    restart() {
      db.close();
      db = new DatabaseSync(file);
    },
    count() {
      return db.prepare("SELECT COUNT(*) AS total FROM inbox").get().total;
    },
  };
}

test("Linkarooie • a late pass cannot release Moss's hold", async (t) => {
  const f = fixture(t);
  const trace = [
    pass,
    { ...fail, status: "pending" },
    fail,
    fail,
    fail,
    { ...pass, head: bad },
    { status: "429" },
    { status: "denied" },
    { ...repair, status: "pending" },
    repair,
    repair,
  ];
  const receipts = [];
  for (const [i, job] of trace.entries()) {
    receipts.push(
      await f.poll(job, i === 2 ? { sendOnce: async () => "rejected" } : {}),
    );
    if (i === 3) f.restart();
  }
  assert.deepEqual(
    receipts.map((r) => r.result),
    [
      "healthy",
      "pending",
      "rejected",
      "investigate",
      "repeat",
      "stale",
      "unknown",
      "unknown",
      "pending",
      "recovered",
      "healthy",
    ],
  );
  assert.equal(receipts[3].request.lastGood, good);
  for (const row of receipts.slice(2, 9)) assert.equal(row.state.hold, bad);
  assert.equal(receipts[9].state.lastGood, fixed);
  assert.equal(receipts[10].state.hold, null);
  assert.deepEqual(f.calls, { status: 11, excerpt: 2, send: 1 });
  assert.equal(f.count(), 1);
});

test("A lost acknowledgement and a process restart leave one investigation", async (t) => {
  const f = fixture(t);
  const persist = f.store.compareAndSwap;
  f.store.compareAndSwap = async (...args) => {
    if (args[2].result === "investigate") throw Error("lost acknowledgement");
    return persist(...args);
  };
  await assert.rejects(f.poll(fail), /lost acknowledgement/);
  f.restart();
  f.store.compareAndSwap = persist;
  assert.equal((await f.poll(fail)).result, "investigate");
  assert.equal((await f.poll(fail)).result, "repeat");
  assert.equal(f.calls.send, 2);
  assert.equal(f.count(), 1);
});

test("An overlapping poll yields and pause cancels work before delivery", async (t) => {
  const f = fixture(t);
  const pending = Promise.withResolvers();
  const reading = Promise.withResolvers();
  const run = pollWatchCi(
    target,
    f.store,
    {
      readStatus: async () => fail,
      readExcerpt: async () => {
        reading.resolve();
        return pending.promise;
      },
    },
    1000,
  );
  await reading.promise;
  assert.equal((await pollWatchCi(target, f.store, {}, 1001)).result, "busy");
  await pauseWatchCi(target, f.store, true);
  pending.resolve(assertion);
  assert.equal((await run).result, "paused");
  assert.equal((await f.poll(fail)).result, "paused");
  assert.deepEqual(f.calls, { status: 0, excerpt: 0, send: 0 });
  f.restart();
  await pauseWatchCi(target, f.store, false);
  assert.equal((await f.poll(fail)).result, "investigate");
});

test("Superseded runs and unverified ancestry leave the failed SHA intact", async (t) => {
  const f = fixture(t);
  await f.poll(fail);
  for (const stale of [
    pass,
    { ...repair, successorOf: undefined },
    { ...repair, successorOf: good },
    { ...repair, sha: bad, head: bad },
  ]) {
    const row = await f.poll(stale);
    assert.equal(row.result, "stale");
    assert.equal(row.state.hold, bad);
    assert.equal(row.state.lastRead, 300000);
  }
});

test("Missing, malformed and unrelated required checks never count as a pass", async (t) => {
  const f = fixture(t);
  for (const invalid of [
    null,
    { status: "missing" },
    { ...pass, sha: "broken" },
    { ...pass, run: 0 },
    ...["repository", "ref", "name", "workflow"].map((k) => ({
      ...pass,
      [k]: k,
    })),
  ]) {
    assert.equal((await f.poll(invalid)).result, "unknown");
  }
  assert.equal(f.calls.send, 0);
  assert.notEqual(
    watchCiKey(target),
    watchCiKey({ ...target, workspace: "other" }),
  );
});

test("Denied and oversized excerpts are held, with no reads during backoff", async (t) => {
  const f = fixture(t);
  await f.poll(pass);
  const denied = await f.poll(fail, {
    readExcerpt: async () => ({ status: "denied", retryAt: 1200000 }),
  });
  assert.equal(denied.state.reason, "denied");
  assert.equal(denied.state.hold, bad);
  assert.equal(denied.state.lastRead, 300000);
  assert.equal((await f.poll(fail)).result, "backoff");
  assert.equal(f.calls.status, 2);
  for (const raw of [null, "🌲".repeat(2200), "", assertion.repeat(200)]) {
    assert.equal(
      (await f.poll(fail, { readExcerpt: async () => raw })).result,
      "unknown",
    );
  }
  assert.equal(f.count(), 0);
  assert.equal((await f.poll(fail)).result, "investigate");
});

test("Free text stays out of requests. A rerun distinguishes changed failures", async (t) => {
  const f = fixture(t);
  const raw = "private string";
  const row = await f.poll(
    { ...fail, extra: raw },
    {
      readExcerpt: async () =>
        raw + "\n2026-12-27T07:12:09.003Z " + assertion + "\r\n" + raw,
    },
  );
  assert.equal(row.request.excerpt, assertion);
  assert.ok(!JSON.stringify(row).includes(raw));
  assert.equal((await f.poll({ ...fail, attempt: 2 })).result, "repeat");
  const next = await f.poll(
    { ...fail, attempt: 3 },
    { readExcerpt: async () => assertion + raw },
  );
  assert.equal(next.result, "investigate");
  assert.ok(!JSON.stringify(next).includes(raw));
  assert.equal(
    (await f.poll({ ...fail, attempt: 4, step: 3 })).result,
    "investigate",
  );
  assert.equal(f.count(), 3);
});

test("A receiver that loses its reply sees the same key after restart", async (t) => {
  const f = fixture(t, true);
  assert.equal((await f.poll(fail)).result, "uncertain");
  assert.equal(f.count(), 1);
  f.restart();
  assert.equal((await f.poll(fail)).result, "investigate");
  assert.equal(f.calls.send, 2);
  assert.equal(f.count(), 1);
});

test("native comparisons keep pauses and backoff distinct from incidents", async () => {
  const {default: evidence} = await import("../benchmarks/watch-ci/native.json", {with:{type:"json"}});
  const {installed, every, lost, candidateLost, rejectInstalled, rejectCandidate} = evidence.receipts;
  assert.deepEqual(installed.observations, every.observations);
  assert.deepEqual(installed.requestsByPoll, [0,0,1,0,0,0,0,0,0,0,0]);
  for (const row of [lost, candidateLost, rejectInstalled, rejectCandidate]) {
    assert.equal(row.requests, 2);
    assert.equal(row.cases, 1);
    assert.equal(row.modelCalls, 1 + row.pauseNotices);
  }
  for (const run of [evidence.fiveMinute.accepted, evidence.fiveMinute.every]) {
    assert.ok(run.earlyByMs > 0);
    assert.ok(!run.capturedReadIndices.includes(8));
    assert.equal(run.requestsByPoll[8], 0);
    assert.equal(run.requestsByPoll.reduce((sum, n) => sum+n, 0), run.requests);
    assert.deepEqual(run.observations.slice(8), ["unknown","recovered","healthy"]);
    assert.ok(run.finalReadConfirmedByState);
  }
});
