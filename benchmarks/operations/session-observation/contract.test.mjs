// Research fixture only. This describes projection boundaries, not a Rex wire format.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { z } from "zod";
import { commandCentreUnknownSection } from "../../../src/lib/command-centre-contract.ts";

const selection = {
  workspace: "test-workspace",
  repository: "loftwah/app-composer",
  issue: 1014,
  session: "selected",
  host: "local",
  epoch: 1,
};
const event = z
  .strictObject({
    ...Object.fromEntries(
      Object.entries(selection).map(([k, v]) => [k, z.literal(v)]),
    ),
    sequence: z.int().nonnegative(),
    observed: z.int().nonnegative(),
    state: z.enum(["working", "blocked", "done", "error", "exit", "cancelled"]),
    reason: z.enum(["permission", "question", "auth"]).optional(),
  })
  .refine((v) => (v.state === "blocked") === Boolean(v.reason));

const unknown = () =>
  commandCentreUnknownSection.parse({
    state: "unknown",
    reason: "Check the selected source again.",
  });
// A reconnect needs a new, explicitly checked snapshot. No carried status from stale events.
function observe({ active, source }) {
  let previous = -1;
  let connected = true;
  return (value, now) => {
    if (!active()) connected = false;
    if (!connected) return unknown();
    const parsed = event.safeParse(value);
    if (!parsed.success) return unknown();
    const { state, reason, observed, sequence } = parsed.data;
    if (observed > now || now - observed > 30000 || sequence <= previous)
      return unknown();
    if (previous !== -1 && sequence !== previous + 1) {
      connected = false;
      return unknown();
    }
    previous = sequence;
    if (["exit", "cancelled"].includes(state)) {
      connected = false;
      return unknown();
    }
    return {
      schema: "session-activity/fixture-1",
      source,
      observed,
      state,
      reason,
      issue:
        "https://github.com/" +
        selection.repository +
        "/issues/" +
        selection.issue,
      next:
        state === "blocked"
          ? "Check the original session."
          : "Check the issue receipt.",
    };
  };
}
const synthetic = (active = () => true) =>
  observe({ active, source: "synthetic" });
const sample = (patch = {}) => ({
  ...selection,
  state: "working",
  observed: 1000,
  sequence: 1,
  ...patch,
});
test("synthetic question and permission paths cannot grant an action or confirm delivery", () => {
  for (const reason of ["permission", "question", "auth"]) {
    const project = synthetic();
    for (const [i, state] of [
      "working",
      "blocked",
      "working",
      "done",
    ].entries()) {
      const value = project(
        sample({
          state,
          sequence: i + 1,
          ...(state === "blocked" ? { reason } : {}),
        }),
        1000,
      );
      assert.equal(value.state, state);
      assert.equal(value.source, "synthetic");
      assert.equal(
        value.issue,
        "https://github.com/loftwah/app-composer/issues/1014",
      );
      assert.equal("release" in value, false);
      assert.equal("approval" in value, false);
    }
  }
});
test("synthetic missing, stale, unrelated or untrusted inputs produce a fixed unknown section", () => {
  for (const value of [
    null,
    {},
    sample({ observed: 0 }),
    sample({ observed: 40000 }),
    sample({ repository: "other/repo" }),
    sample({ host: "other" }),
    sample({ session: "other" }),
    sample({ workspace: "other" }),
    sample({ epoch: 2 }),
    sample({ issue: 11 }),
    sample({ state: "blocked" }),
    sample({ state: "<img>" }),
    sample({ text: "x".repeat(100000) }),
    sample({ reason: "\x1b]7501;bogus\x07" }),
    sample({ state: "PRODUCTION_VERIFIED" }),
  ])
    assert.deepEqual(synthetic()(value, 31001), unknown());
});
test("synthetic disconnect, loss, restart, cancellation, duplicate, replay and revocation", () => {
  for (const end of [
    { state: "exit" },
    { state: "cancelled" },
    { sequence: 4 },
  ]) {
    const project = synthetic();
    assert.equal(project(sample(), 1000).state, "working");
    assert.deepEqual(project(sample(), 1000), unknown());
    assert.deepEqual(project(sample({ sequence: 2, ...end }), 1000), unknown());
    assert.deepEqual(
      project(sample({ sequence: 3, state: "done" }), 1000),
      unknown(),
    );
    assert.equal(
      synthetic()(sample({ sequence: 8, state: "error" }), 1000).state,
      "error",
    );
  }
  let allowed = true;
  const project = synthetic(() => allowed);
  assert.equal(project(sample(), 1000).state, "working");
  allowed = false;
  assert.deepEqual(project(sample({ sequence: 2 }), 1000), unknown());
  allowed = true;
  assert.deepEqual(project(sample({ sequence: 3 }), 1000), unknown());
});
test("real local #1014 test process reports start and exit only", async () => {
  const project = observe({
    active: () => true,
    source: "node " + process.version,
  });
  const child = spawn(
    process.execPath,
    [
      "--test",
      "--test-reporter=tap",
      "--test-name-pattern=OpenDesign",
      "tests/admin-brand-skin.test.mjs",
    ],
    {
      cwd: new URL("../../../", import.meta.url),
      stdio: ["ignore", "pipe", "ignore"],
      env: {},
      timeout: 15000,
    },
  );
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => {
    output = (output + chunk).slice(0, 2048);
  });
  const end = once(child, "close");
  await once(child, "spawn");
  const record = (sequence, state) =>
    project(
      { ...selection, sequence, state, observed: Date.now() },
      Date.now(),
    );
  const running = record(1, "working");
  const [code, signal] = await end;
  const finished = record(
    2,
    code === 0 && /^ok 1 - OpenDesign handoff /m.test(output)
      ? "done"
      : "error",
  );
  console.log({ running, finished, code, signal });
  assert.equal(running.state, "working");
  assert.equal(code, 0);
  assert.equal(finished.state, "done");
});
