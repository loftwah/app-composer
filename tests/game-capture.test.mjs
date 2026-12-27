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
