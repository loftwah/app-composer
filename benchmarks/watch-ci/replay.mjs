import { traceFor } from "./trace.mjs";
// Deliberately separate historical observations from current branch watches.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import {
  openWatch,
  readLog,
  selection,
} from "../../scripts/watch-ci-local.mjs";
const cases = [
  {
    target: selection(["emdash-cms/emdash", "main", "ci.yml", "Browser Tests"]),
    source: "emdash-cms/emdash",
    event: "push",
    step: "Test admin UI (1/2)",
    failure: [
      51042080482,
      157593180961,
      "7d83924ada44ad4025a676bf99577b8af33c1934",
    ],
    success: [
      51048699675,
      157616737174,
      "3bccb42a5ee4e2744acfd7f487b87078e8b7e815",
    ],
  },
  {
    target: selection(["rust-lang/rustlings", "docs_link", "rust.yml", "fmt"]),
    source: "Iurig/rustlings",
    event: "pull_request",
    step: "rustfmt",
    failure: [
      49137856184,
      151155665604,
      "0bb64157270f76554c8f7ba114823f87b540e8bc",
    ],
    success: [
      49138051438,
      151156287443,
      "18f1e6642d757349b296f399ada1fa5092011346",
    ],
  },
];
async function capture(item) {
  const { repository, ref, workflow, name } = item.target;
  const started = performance.now();
  const counts = { metadata: 0, logs: 0 };
  function get(path) {
    counts.metadata++;
    const res = spawnSync(
      "gh",
      ["api", "--hostname", "github.com", "repos/" + repository + "/" + path],
      {
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 12000,
        maxBuffer: 2000000,
      },
    );
    if (res.status !== 0)
      throw Error("Public metadata unavailable. Use the archived observation.");
    return JSON.parse(res.stdout);
  }
  const steps = [];
  for (const result of ["failure", "success"]) {
    const [run, id, sha] = item[result];
    const row = get("actions/runs/" + run);
    if (
      row.id !== run ||
      row.head_sha !== sha ||
      row.event !== item.event ||
      row.path !== ".github/workflows/" + workflow ||
      row.head_branch !== ref ||
      row.repository?.full_name !== repository ||
      row.repository.private !== false ||
      row.head_repository?.full_name !== item.source ||
      row.run_attempt !== 1 ||
      row.status !== "completed" ||
      row.conclusion !== result
    )
      throw Error("Unexpected run");
    const page = get("actions/runs/" + run + "/attempts/1/jobs?per_page=100");
    const matches = page.jobs.filter((j) => j.name === name);
    const job = matches[0];
    if (
      page.total_count !== page.jobs.length ||
      matches.length !== 1 ||
      job.id !== id ||
      job.run_id !== run ||
      job.head_sha !== sha ||
      job.run_attempt !== 1 ||
      job.status !== "completed" ||
      job.conclusion !== result
    )
      throw Error("Unexpected job");
    const found = job.steps.filter((s) => s.name === item.step);
    if (
      found.length !== 1 ||
      found[0].conclusion !== result ||
      !Number.isSafeInteger(found[0].number)
    )
      throw Error("Unexpected step");
    steps.push(found[0].number);
  }
  const compare = get(
    "compare/" + item.failure[2] + "..." + item.success[2] + "?per_page=1",
  );
  if (
    compare.status !== "ahead" ||
    compare.merge_base_commit?.sha !== item.failure[2]
  )
    throw Error("Unverified recovery");
  counts.logs++;
  const marker = await readLog(repository, item.failure[1], counts);
  if (typeof marker !== "string")
    throw Error("Log unavailable or incomplete. Use the archived observation.");
  return {
    item,
    steps,
    ahead: compare.ahead_by,
    counts,
    marker,
    elapsedMs: Math.round(performance.now() - started),
  };
}
const refresh = process.argv[2] === "--refresh";
if (process.argv.length !== (refresh ? 3 : 2))
  throw Error(
    "Run without arguments or use --refresh for the two public histories.",
  );
const archive = refresh
  ? null
  : JSON.parse(readFileSync(new URL("./observations.json", import.meta.url)));
const observations = [];
for (const [i, item] of cases.entries()) {
  const receipt = refresh ? await capture(item) : archive.observations[i];
  assert.deepEqual(receipt.item, item);
  observations.push(receipt);
}
if (refresh) {
  console.log(
    JSON.stringify(
      {
        observed: new Date(),
        node: process.version,
        gh: spawnSync("gh", ["--version"], { encoding: "utf8" }).stdout.split(
          "\n",
        )[0],
        observations,
      },
      null,
      2,
    ),
  );
} else {
  const reports = [];
  for (const observation of observations)
    reports.push(await replay(observation));
  console.log(JSON.stringify(reports, null, 2));
}

async function replay({ item, marker, steps, ahead }) {
  const { target } = item;
  const { trace, red, green } = traceFor({ item, steps });
  async function trial(promptEach) {
    const start = performance.now();
    const effects = new Set();
    const counts = {
      metadataReads: 0,
      markerReads: 0,
      fakeRequests: 0,
      handoffs: 0,
      duplicates: 0,
      modelRequests: 0,
      inputTokens: 0,
      outputTokens: 0,
    };
    function fakeReviewer(brief) {
      counts.fakeRequests++;
      if (!brief.ready) return;
      counts.handoffs++;
      if (effects.has(brief.caseKey)) counts.duplicates++;
      effects.add(brief.caseKey);
    }
    let current;
    const watch = openWatch(":memory:", target, {
      reader: () => {
        counts.metadataReads++;
        return current;
      },
      excerpt: () => {
        counts.markerReads++;
        return marker;
      },
    });
    let now = Date.now();
    const polls = [];
    let investigation;
    try {
      for (const [label, row, expected] of trace) {
        current = row;
        now += 300000;
        if (expected === "paused") await watch.command("pause", now);
        const { poll, state } = await watch.command("tick", now);
        assert.equal(poll.result, expected);
        if (expected === "paused") await watch.command("resume", now);
        if (expected === "stale") assert.equal(state.hold, red.sha);
        if (expected === "recovered") assert.equal(state.lastGood, green.sha);
        const before = counts.fakeRequests;
        if (expected !== "paused" && (promptEach || poll.newRequests)) {
          const brief = poll.newRequests
            ? await watch.command("investigate", now)
            : { ready: false };
          if (brief.ready) investigation = brief;
          fakeReviewer(brief);
        }
        polls.push({
          label,
          result: poll.result,
          hold: state.hold,
          fakeRequests: counts.fakeRequests - before,
        });
      }
      assert.equal(counts.handoffs, 1);
      assert.equal(counts.markerReads, 1);
      assert.equal(counts.fakeRequests, promptEach ? trace.length - 1 : 1);
      assert.equal((await watch.command("investigate", now)).ready, false);
      return {
        polls,
        counts,
        missed: 1 - effects.size,
        elapsedMs: +(performance.now() - start).toFixed(3),
        ...(!promptEach && { investigation }),
      };
    } finally {
      watch.close();
    }
  }
  return {
    scope:
      "Historical observations with simulated five-minute ticks and counted fakes. No live watch, inference or sends.",
    target,
    ahead,
    codeFirst: await trial(false),
    promptEveryActivePoll: await trial(true),
  };
}
