import { test } from "node:test";
import assert from "node:assert/strict";
import { captureLab } from "./helpers/capture-lab.mjs";
import { inspectCapture } from "../src/lib/game-capture.ts";
const identity = {
  project: "fighter",
  environment: "local",
  capture: "trial42",
};
const sample = {
  ...identity,
  schema: "composer.game-capture/1",
  source: "d".repeat(40),
  build: "v1",
  content: "v2",
  config: "warm",
  rules: "v1",
  session: "trial",
  revision: 2,
  observedAt: "2026-12-02T08:21:12Z",
  durationMs: 5100,
  fidelity: "checkpoint",
  dropped: 1,
  result: "win",
  facts: { phase: "won", charge: 2 },
  steps: ["start", "play"],
  nativeDigest: "3".repeat(64),
};
const args = { ...identity, report: JSON.stringify(sample) };
test("only a current grant for the selected summary can inspect the supplied file", async (t) => {
  const lab = await captureLab();
  t.after(() => lab.close());
  for (const invalid of [
    { ...sample, save: "dump" },
    { ...sample, facts: { player: { id: "personal" } } },
    { ...sample, steps: ["https://example.test"] },
    { ...sample, durationMs: 61000 },
    { ...sample, steps: ["ec_pat_FICTION"] },
    { ...sample, source: "HEAD" },
  ])
    assert.throws(() =>
      inspectCapture({ ...args, report: JSON.stringify(invalid) }),
    );
  assert.throws(() =>
    inspectCapture({ ...args, report: " ".repeat(17000) + args.report }),
  );
  lab.issue(args);
  assert.deepEqual(await lab.inspect(args), inspectCapture(args));
  for (const change of [
    { project: "shoalshot" },
    { environment: "preview" },
    { capture: "other" },
  ]) {
    await assert.rejects(lab.inspect({ ...args, ...change }), { status: 403 });
    await assert.rejects(
      lab.inspect({
        ...args,
        report: JSON.stringify({ ...sample, ...change }),
      }),
      { status: 400 },
    );
  }
  await assert.rejects(lab.inspect({ ...args, command: "replay" }), {
    status: 403,
  });
  await assert.rejects(lab.inspect(args, { ...lab.owner, role: 40 }), {
    status: 403,
  });
  await assert.rejects(lab.inspect(args, { ...lab.owner, id: "other" }), {
    status: 403,
  });
  lab.revoke();
  await assert.rejects(lab.inspect(args), { status: 403 });
  lab.issue(args, Date.now() - 1000);
  await assert.rejects(lab.inspect(args), { status: 403 });
  lab.revoke();
  lab.issue(args, undefined, "mcp:tools:composer-stacks");
  await assert.rejects(lab.inspect(args), { status: 403 });
});

const gameExamples = [
  {
    project: "bubbles",
    content: "classic",
    rules: "classic-1.0.0",
    config: "default",
    revision: 1,
    dropped: 0,
    fidelity: "partial",
    result: "win",
    steps: ["play-classic", "finish-round", "check-replay", "compare-shot-log"],
    facts: {
      mode: "classic",
      replaySchema: 1,
      saveSchema: 1,
      shots: 10,
      score: 25,
      remaining: 0,
      current: 0,
      preview: 0,
      foulsLeft: 2,
      finish: "win",
      matched: true,
    },
  },
  {
    project: "protocol-11",
    content: "protocol11",
    rules: "replay-1",
    config: "table-" + "a".repeat(64),
    result: "move-observation",
    durationMs: 0,
    steps: ["table-menu", "move-snapshot", "review-summary"],
    facts: {
      mode: "remote",
      round: 2,
      turn: 3,
      viewer: 1,
      phase: "after_draw",
      command: "pending",
      connection: "reconnecting",
      resynchronising: true,
      legalCount: 0,
      protocols: 1,
      replay: "in_progress",
      actions: 1,
      transitions: 1,
      events: 2,
    },
  },
];
for (const example of gameExamples)
  test(
    example.project +
      " keeps native data out of reports and scopes the agent to one capture",
    async (t) => {
      const lab = await captureLab();
      t.after(() => lab.close());
      const value = {
        ...sample,
        ...example,
        build: sample.source,
        session: crypto.randomUUID(),
        capture: crypto.randomUUID(),
      };
      const input = {
        project: value.project,
        capture: value.capture,
        environment: value.environment,
        report: JSON.stringify(value),
      };
      lab.issue(input);
      assert.deepEqual(inspectCapture(input).data, value);
      assert.deepEqual(await lab.inspect(input), inspectCapture(input));
      for (const change of [
        { facts: { ...value.facts, hand: 1 } },
        { facts: { ...value.facts, seed: 1 } },
        { facts: { ...value.facts, mode: "other" } },
        { result: "other" },
        { steps: ["private"] },
        { session: "alias" },
        { build: "other" },
      ]) {
        const bad = {
          ...input,
          report: JSON.stringify({ ...value, ...change }),
        };
        assert.throws(() => inspectCapture(bad));
        await assert.rejects(lab.inspect(bad), { status: 400 });
      }
      await assert.rejects(lab.inspect({ ...input, project: "fighter" }), {
        status: 403,
      });
      lab.revoke();
      await assert.rejects(lab.inspect(input), { status: 403 });
    },
  );
