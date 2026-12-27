import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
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
