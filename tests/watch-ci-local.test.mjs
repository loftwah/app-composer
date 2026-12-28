import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { observe, readGitHub } from "../scripts/watch-ci-github.mjs";
import { openWatch, selection } from "../scripts/watch-ci-local.mjs";

const args = ["lab/linkarooie", "counter", "assert.yml", "tenant-counts"];
const target = selection(args);
const sha = "a".repeat(40);
function fixture() {
  const run = {
    id: 102,
    run_attempt: 1,
    status: "completed",
    head_branch: "counter",
    head_sha: sha,
    head_repository: { full_name: args[0] },
    path: ".github/workflows/assert.yml",
    event: "push",
  };
  const job = {
    id: 19,
    run_id: 102,
    run_attempt: 1,
    head_sha: sha,
    name: args[3],
    status: "completed",
    conclusion: "failure",
    steps: [{ number: 3, conclusion: "failure" }],
  };
  return [
    { commit: { sha } },
    { workflow_runs: [run] },
    { total_count: 1, jobs: [job] },
    { commit: { sha } },
  ];
}
test("Read only a complete and unambiguous job at the current head", async () => {
  for (const mutate of [
    (rows) => (rows[3].commit.sha = "b".repeat(40)),
    (rows) =>
      (rows[1].workflow_runs[0].head_repository.full_name = "other/project"),
    (rows) => (rows[2].total_count = 101),
    (rows) => (rows[2].jobs[0].run_attempt = 2),
    (rows) => (rows[2].jobs[0].conclusion = "skipped"),
    (rows) => (rows[2].jobs[0].steps = []),
  ]) {
    const rows = fixture();
    mutate(rows);
    assert.equal(
      (await readGitHub(target, {}, async () => rows.shift())).status,
      "missing",
    );
  }
  assert.throws(() => selection(["../test", ...args.slice(1)]));
  assert.throws(() => selection([...args, "extra"]));
});
test("Public rate limit prevents a second request", async () => {
  const metrics = { calls: 0 };
  const limited = await observe(
    target,
    {},
    metrics,
    async () =>
      new Response(null, { status: 429, headers: { "retry-after": "900" } }),
  );
  assert.equal(limited.status, "429");
  assert.ok(limited.retryAt > Date.now() + 890000);
  assert.equal(metrics.calls, 1);
});
test("One inbox entry survives reopen, even when the feedback is repeated", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ci-local-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let reads = 0;
  const options = {
    reader: (previous) => {
      const rows = fixture();
      return readGitHub(target, previous, async () => rows.shift());
    },
    excerpt: () => {
      reads++;
      return "do not copy this line\nFAIL Fern: 2 (expected 2) · Moss: 0 (expected 1)";
    },
  };
  for (const result of ["investigate", "repeat"]) {
    const watch = openWatch(join(dir, "desk.sqlite"), target, options);
    try {
      const response = await watch.command("run");
      assert.equal(response.poll.result, result);
      assert.equal(response.inbox.length, 1);
      assert.match(response.inbox[0].prompt, /Moss: 0/);
      assert.doesNotMatch(JSON.stringify(response), /do not copy/);
    } finally {
      watch.close();
    }
  }
  assert.equal(reads, 1);
});
test("Owner pause sticks across a new agent session. No network on a paused check.", async (t) => {
  const HOME = mkdtempSync(join(tmpdir(), "watch-home-"));
  t.after(() => rmSync(HOME, { recursive: true, force: true }));
  const script = "scripts/watch-ci.mjs";
  const owner = (action) =>
    JSON.parse(
      execFileSync(process.execPath, [script, action, ...args], {
        env: { HOME },
      }),
    );
  assert.equal(owner("pause").state.paused, true);
  const client = new Client({ name: "local-watch-test", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [script, "mcp", ...args],
      env: { HOME },
    }),
  );
  try {
    const call = async (action) =>
      JSON.parse(
        (await client.callTool({ name: "watch_ci", arguments: { action } }))
          .content[0].text,
      );
    const { poll } = await call("run");
    assert.equal(poll.result, "paused");
    assert.equal(poll.calls, 0);
    assert.equal((await call("resume")).state.paused, false);
    assert.equal(owner("inspect").state.paused, false);
  } finally {
    await client.close();
  }
});

test("Log transport drops escapes and private text, refuses partial evidence", async () => {
  const { summariseLog, logCap } =
    await import("../scripts/watch-ci-local.mjs");
  const metrics = {};
  const assertion = "FAIL Fern: 2 (expected 2) · Moss: 0 (expected 1)";
  const raw =
    "hidden data ".repeat(1500) +
    "\n2026-12-28T03:05:12.002Z \x1b[31m" +
    assertion +
    "\x1b[0m\r\n##[error]AssertionError: hidden data";
  assert.equal(summariseLog(Buffer.from(raw), metrics), assertion);
  assert.equal(metrics.assertionErrors, 1);
  assert.equal(metrics.errorAnnotations, 1);
  assert.ok(!JSON.stringify(metrics).includes("hidden"));
  assert.equal(
    summariseLog(Buffer.from(assertion + " extra"), {}),
    "No recognised assertion in the available log.",
  );
  for (const size of [0, logCap + 1])
    assert.equal(summariseLog(Buffer.alloc(size), {}).status, "incomplete");
  const rows = fixture();
  rows.at(-1).commit.sha = "b".repeat(40);
  const selected = {};
  assert.equal(
    (await readGitHub(target, {}, async () => rows.shift(), selected)).status,
    "missing",
  );
  assert.deepEqual(selected, { headChanged: true });
});

test("A due check survives a restart. The local brief requires a current verified failure.", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ci-due-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let reads = 0;
  let interrupted = false;
  async function call(action, now) {
    const watch = openWatch(join(dir, "watch.sqlite"), target, {
      reader: (previous) => {
        reads++;
        if (interrupted) return { status: "missing" };
        const rows = fixture();
        return readGitHub(target, previous, async () => rows.shift());
      },
      excerpt: () => "FAIL Fern: 2 (expected 2) · Moss: 0 (expected 1)",
    });
    try {
      return await watch.command(action, now);
    } finally {
      watch.close();
    }
  }
  const first = await call("tick", 100);
  assert.equal(first.poll.result, "investigate");
  assert.equal(first.nextCheck, 300100);
  assert.equal((await call("tick", 300099)).poll.result, "early");
  assert.equal(reads, 1);
  const brief = await call("investigate", 300099);
  assert.equal(brief.ready, true);
  assert.match(brief.verify, /both workspace orders/);
  assert.equal(brief.request.jobId, 19);
  assert.equal((await call("tick", 300100)).poll.result, "repeat");
  await call("pause", 300101);
  assert.equal((await call("investigate", 300102)).ready, false);
  await call("resume", 300103);
  assert.equal((await call("investigate", 300104)).ready, false);
  assert.equal((await call("investigate", 900101)).ready, false);
  interrupted = true;
  const unknown = await call("run", 900102);
  assert.equal(unknown.verification, "unconfirmed");
  assert.equal(unknown.poll.jobId, null);
  assert.equal(unknown.poll.run, null);
  assert.equal(unknown.state.latest.jobId, 19);
  assert.equal((await call("investigate", 900104)).ready, false);
  assert.equal((await call("run", 900105)).poll.jobId, null);
  assert.equal(reads, 3);
});

test("Both public histories replay offline without touching a live watch", () => {
  const output = execFileSync(
    process.execPath,
    ["benchmarks/watch-ci/replay.mjs"],
    { encoding: "utf8" },
  );
  assert.equal(output.match(/"fakeRequests": 6/g)?.length, 2);
  assert.equal(output.match(/"missed": 0/g)?.length, 4);
  assert.equal(output.match(/"modelRequests": 0/g)?.length, 4);
});

test(
  "The CLI probes once, reads once and never forwards terminal controls or a partial result",
  { skip: process.platform === "win32" },
  (t) => {
    const dir = mkdtempSync(join(tmpdir(), "ci-log-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(
      join(dir, "gh"),
      `#!${process.execPath}
const fs=require("node:fs");
if (process.argv.includes("--help")) process.exit(process.env.LEGACY?1:0);
fs.appendFileSync(process.env.CALLS,JSON.stringify(process.argv.slice(2))+"\\n");
if (!!process.env.LEGACY===process.argv.includes("--allow-escape-sequences")) process.exit(2);
process.stderr.write("private stderr");
process.stdout.write("private stdout\\n"+"x".repeat(10000)+"\\n\\x1b[31mFAIL Fern: 2 (expected 2) · Moss: 0 (expected 1)\\x1b[0m\\n");
if (process.env.BROKEN) process.exitCode=1;
`,
      { mode: 0o700 },
    );
    const calls = join(dir, "calls");
    for (const env of [{}, { LEGACY: "1" }, { BROKEN: "1" }]) {
      const result = execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
      import {readLog} from "./scripts/watch-ci-local.mjs";
      const metrics={};
      console.log(JSON.stringify([await readLog("example/lab",123,metrics),metrics]));
    `,
        ],
        { encoding: "utf8", env: { ...env, CALLS: calls, PATH: dir } },
      );
      assert.doesNotMatch(result, /private|u001b/);
      const [excerpt] = JSON.parse(result);
      if (env.BROKEN) assert.equal(excerpt.status, "incomplete");
      else
        assert.equal(
          excerpt,
          "FAIL Fern: 2 (expected 2) · Moss: 0 (expected 1)",
        );
    }
    const reads = readFileSync(calls, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.deepEqual(
      reads.map((row) => row.at(-1)),
      Array(3).fill("repos/example/lab/actions/jobs/123/logs"),
    );
  },
);

test("A same-head rerun or a superseding run cannot lift the failed revision", async () => {
  const hold = "c".repeat(40);
  for (const change of [
    { id: 103 },
    { run_attempt: 2 },
    { status: "queued" },
    null,
    {},
  ]) {
    const rows = fixture();
    const run = rows[1].workflow_runs[0];
    run.conclusion = "success";
    rows[2].jobs[0].conclusion = "success";
    rows.splice(
      3,
      0,
      { status: "ahead", merge_base_commit: { sha: hold } },
      { workflow_runs: change ? [{ ...run, ...change }] : [] },
    );
    const selected = {};
    const row = await readGitHub(
      target,
      { hold },
      async () => rows.shift(),
      selected,
    );
    if (change && Object.keys(change).length === 0)
      assert.equal(row.successorOf, hold);
    else {
      assert.equal(row.status, "missing");
      assert.equal(selected.runChanged, true);
    }
  }
});

test("The optional judgment remains bound to two ambiguous public cases", () => {
  const freeze = JSON.parse(
    execFileSync(process.execPath, ["benchmarks/watch-ci/triage.mjs"]),
  );
  const report = JSON.parse(readFileSync("benchmarks/watch-ci/triage.json"));
  assert.deepEqual(report.freeze, freeze);
  assert.equal(report.runs.length, 2);
  assert.equal(
    report.runs.reduce((n, r) => n + r.inputTokens, 0),
    1276,
  );
  for (const run of report.runs) {
    for (const key of ["case1", "case2"]) {
      assert.equal(run.answers[key + "-route"].choice, "inspect");
      assert.equal(run.answers[key + "-evidence"].choice, "generic");
    }
  }
});

test("Credentialled metadata checks visibility before any job access", async () => {
  const repo = {
    full_name: target.repository,
    private: false,
    visibility: "public",
    fork: false,
  };
  for (const change of [
    { private: true },
    { full_name: "other/lab" },
    { fork: true },
    { visibility: "internal" },
    { visibility: undefined },
    {},
  ]) {
    const metrics = { calls: 0 };
    const rows = [{ ...repo, ...change }, ...fixture()];
    const paths = [];
    const observed = await observe(
      target,
      {},
      metrics,
      async (url) => {
        paths.push(url);
        return Response.json(rows.shift());
      },
      {},
      true,
    );
    assert.equal(paths[0], "https://api.github.com/repos/" + target.repository);
    if (Object.keys(change).length) {
      assert.equal(observed.status, "denied");
      assert.equal(paths.length, 1);
    } else {
      assert.equal(observed.status, "fail");
      assert.equal(paths.length, 5);
    }
  }
});

test("Replay the public Academy checks including the missing observation, retry and recovery", async (t) => {
  const { target, observations, brief, recovery } = JSON.parse(
    readFileSync("benchmarks/watch-ci/academy.json"),
  );
  let current;
  let logs = 0;
  const watch = openWatch(":memory:", target, {
    reader: () => current,
    excerpt: () => {
      logs++;
      return brief.excerpt;
    },
  });
  t.after(() => watch.close());
  for (const row of observations) {
    const now = Date.parse(row.checkedAt);
    const job = row.observed;
    current = job
      ? {
          ...target,
          ...job,
          head: job.sha,
          ...(row.hold
            ? { step: brief.step, status: "fail" }
            : { status: "pass" }),
          ...(row.result === "recovered"
            ? { successorOf: recovery.successorOf }
            : {}),
        }
      : { status: "missing" };
    if (row.result === "paused") await watch.command("pause", now);
    const receipt = await watch.command("run", now);
    assert.equal(receipt.poll.jobId, job?.jobId ?? null);
    assert.equal(receipt.poll.result, row.result);
    assert.equal(receipt.poll.newRequests, row.newRequests);
    assert.equal(receipt.state.hold, row.hold);
    if (row.result === "unknown") {
      assert.equal(receipt.verification, "unconfirmed");
      assert.equal(receipt.stale, false);
      assert.equal(receipt.state.latest.jobId, row.previousJobId);
    }
    const detail = await watch.command("investigate", now);
    assert.equal(detail.ready, !!row.hold);
    if (detail.ready) {
      assert.equal(detail.request.lastGood, brief.lastGood);
      assert.equal(detail.hypothesis, brief.hypothesis);
      assert.equal(detail.verify, brief.verify);
    }
  }
  assert.equal(logs, 1);
  assert.equal(
    observations.reduce((n, row) => n + row.calls, 0),
    32,
  );
  assert.equal((await watch.command("inspect")).inbox.length, 1);
});
