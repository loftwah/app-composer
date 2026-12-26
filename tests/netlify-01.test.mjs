import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { axisCoverage } from "../benchmarks/netlify/axis.mjs";
import { creatorHubEventSpec } from "../src/lib/creator-hub-event.mjs";
import { run, complete } from "../benchmarks/suites/netlify-01.mjs";
import plan from "../benchmarks/netlify/cases.json" with { type: "json" };

test("frozen comparison refuses a missing observation even with a judge score", async () => {
  const results = await run();
  assert.equal(results.length, 8);
  assert(results.every((r) => r.status === "pass"));
  assert(
    !complete(plan.cases[4], {
      authority: true,
      privacy: true,
      axisScore: 100,
    }),
  );
});

test("manifest import keeps failures and withheld attempts without exposing paths or prompts", () => {
  const score = Object.fromEntries(
    ["goalAchievement", "environment", "service", "agent"].map((k) => [
      k,
      { score: 80 },
    ]),
  );
  const sample = {
    scenarioKey: "NL-J03",
    prompt: "private",
    runCount: 3,
    runs: [
      { runIndex: 1, exitCode: 0, score },
      { runIndex: 2, exitCode: 1 },
      { runIndex: 3, exitCode: 0, score, withheld: true },
    ],
  };
  const read = (entry) => axisCoverage(JSON.stringify({ results: [entry] }));
  assert.deepEqual(read(sample), [
    { case: "NL-J03", attempted: 3, failed: 1, incomplete: 1, judged: 1 },
  ]);
  assert.throws(() => read({ ...sample, runCount: 4 }));
  assert.throws(() => read({ ...sample, scenarioKey: "private" }));
  assert.throws(() =>
    axisCoverage(JSON.stringify({ results: [sample], loadFailures: [{}] })),
  );
  assert.equal(
    read({ scenarioKey: "NL-J01", exitCode: 0, score: {} })[0].incomplete,
    1,
  );
});

test("the local command explains reviewed pins without revealing supplied content or upgrading anything", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "handoff-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "private-name");
  function refusal(text) {
    writeFileSync(file, text);
    const result = spawnSync(
      process.execPath,
      ["tests/init-pair.integration.mjs", "--handoff", file],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(readFileSync(file, "utf8"), text);
    assert.doesNotMatch(
      result.stderr,
      /private-name|sensitive|fictional\.example/,
    );
    assert.match(result.stderr, /No remote changes/);
    return result.stderr;
  }
  const data = creatorHubEventSpec();
  data.sources[0].commit = "0709b77a4d78699d70eec90114d9c377793f0515";
  data.sources[1].commit = "d871cba6cc21f6c0ae8ab29ac8cf7f1f2bf1d15d";
  const text = () =>
    "sensitive\nSpecification (version 2):\n" + JSON.stringify(data);
  assert.match(refusal(text()), /Review saved app versions/);
  assert.match(refusal(JSON.stringify(data)), /plain text/);
  data.sources[0].repository = "https://fictional.example";
  assert.doesNotMatch(refusal(text()), /Review saved app versions/);
});
