import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import data from "./imported.json" with { type: "json" };
import summary from "./summary.json" with { type: "json" };
import { summarize } from "./summary.mjs";

const architectures = [
  "container-per-thread",
  "isolate-agents",
  "pull-fleet",
  "shared-container",
  "tiered-fleet",
  "tiered-pull-fleet",
];
const tasks = [
  "business-days",
  "cart-merge",
  "csv-parse",
  "money-words",
  "sku-glob",
];
const pristine =
  "959f17d0968c667443b014b4ddd7fb361798e72e5d878979ae559fa6329159b7";
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const amount = (n) => Number.isFinite(n) && n >= 0;
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
const find = (rows, slug, seats) =>
  rows.find((r) => r.slug === slug && r.seats === seats);

function checkRow(r, s, model) {
  assert.equal(r.model, model);
  assert.equal(r.trials.length, r.seats);
  assert.equal(s.attempted, r.seats);
  for (const [i, t] of r.trials.entries()) {
    assert.equal(t.seat, i + 1);
    assert.ok(amount(t.usd) && count(t.tokens) && count(t.elapsedMs));
    for (const key of ["hidden", "visible"]) {
      const total = t[key + "Total"],
        passed = t[key + "Passed"];
      assert.ok(count(total) && total > 0 && count(passed) && passed <= total);
    }
    // The observed upstream labels agree with the hidden tests alone.
    assert.equal(t.passed, t.hiddenPassed === t.hiddenTotal);
  }
  const accepted = r.trials.filter((t) => t.passed === true).length;
  assert.equal(s.passed, accepted);
  assert.equal(s.passRate, accepted / r.seats);
  for (const key of [
    "aiUsd",
    "projectedInfraUsd",
    "makespanMs",
    "containerSeconds",
  ]) {
    assert.ok(amount(r[key]));
    assert.equal(s[key], r[key]);
  }
  assert.ok(Math.abs(sum(r.trials, "usd") - r.aiUsd) <= 0.0000005);
  const projected = s.projectedTotalUsdPerAccepted;
  if (!accepted) assert.equal(projected, null);
  else
    assert.ok(
      amount(projected) &&
        Math.abs((r.aiUsd + r.projectedInfraUsd) / accepted - projected) <
          1e-10,
    );
  assert.equal(r.sweep.leftovers, 0);
  assert.equal(r.sweep.errors, 0);
  return `Imported • ${accepted}/${r.seats} passed. ${accepted ? "Estimated USD " + projected.toFixed(6) + " per accepted seat." : "No accepted seat to price."} Reported sweep clear.`;
}

function checkShapes(input) {
  const { shapes, runs } = input;
  assert.equal(shapes.length, 26);
  assert.equal(new Set(shapes.map((s) => s.slug)).size, 26);
  for (const s of shapes) {
    assert.ok(s.parts.length && s.limits.length && s.name);
    assert.match(s.deployment, /^[a-f0-9]{40}$/);
    assert.match(s.metadata, /^[a-f0-9]{40}$/);
    if (!s.smoke) {
      assert.ok(find(runs, s.slug, 10));
      continue;
    }
    assert.equal(s.smoke.steps.length, 3);
    assert.ok(
      s.smoke.steps.every(
        (step) => step.ok === true && Number.isFinite(Date.parse(step.at)),
      ),
    );
    assert.equal(s.smoke.proved, true);
    assert.equal(s.smoke.errors, 0);
    assert.equal(s.smoke.leftovers, 0);
  }
  assert.deepEqual(summarize(input).counts, {
    verified: 24,
    installable: 1,
    outlined: 1,
    ready: 17,
    planned: 9,
    smoke: 23,
    orderedSmoke: 1,
    fleetOnly: 3,
  });
  return "Imported • 26 shapes, 17 marked ready. Only one of 23 smoke files orders setup, smoke and teardown chronologically. Three have fleet evidence only.";
}

const controls = [
  ["pass", "Misstated pass count", (r, s) => s.passed++],
  [
    "hidden",
    "Missing hidden test total",
    (r) => delete r.trials[0].hiddenTotal,
  ],
  ["cost", "Negative projected cost", (r) => (r.projectedInfraUsd = -1)],
  ["cleanup", "Leftover after sweep", (r) => (r.sweep.leftovers = 1)],
];

export async function audit(input = data) {
  const checks = [];
  function check(id, name, run) {
    try {
      checks.push({ id, name, status: "pass", detail: run() });
    } catch {
      checks.push({
        id,
        name,
        status: "fail",
        detail:
          "Receipt mismatch. Compare this check with the pinned source before using the result.",
      });
    }
  }
  for (const slug of architectures)
    for (const seats of [1, 10]) {
      check(slug + "-" + seats, slug + " · " + seats, () =>
        checkRow(
          find(input.runs, slug, seats),
          find(input.summaries, slug, seats),
          input.model,
        ),
      );
    }
  const winner = () => find(input.runs, "tiered-pull-fleet", 10);
  check("overlap", "Matching fleet records", () => {
    assert.deepEqual(winner(), input.tiered);
    return "Imported • Both reports contain the same ten-seat record. Count it once.";
  });
  check("tasks", "Matched tasks", () => {
    assert.equal(input.runs.length, 12);
    assert.equal(input.summaries.length, 12);
    for (const slug of architectures)
      assert.deepEqual(
        find(input.runs, slug, 10)
          .trials.map((t) => t.task)
          .sort(),
        [...tasks, ...tasks].sort(),
      );
    return "Imported • Five tasks twice in each ten-seat group.";
  });
  check("commands", "Command totals", () => {
    const m = winner().fleetMetrics;
    assert.equal(m.isolateCommands + m.containerCommands, m.totalCommands);
    assert.equal(m.totalCommands, 96);
    assert.equal(m.isolateCommands, 73);
    return "Imported • 73 isolate commands and 23 container commands.";
  });
  check("settlement", "Final queue and spend", () => {
    const { fleetMetrics: m, trials } = winner();
    assert.deepEqual(
      [m.activeSlots, m.queued, m.reservedUsd, m.completed],
      [0, 0, 0, 10],
    );
    assert.ok(Math.abs(sum(trials, "usd") - m.settledUsd) < 1e-10);
    assert.equal(sum(trials, "tokens"), 1230388);
    assert.equal(input.unpricedTurns, 281);
    return "Imported • No active or queued work or reserved USD. 281 unpriced orchestration turns leave the full cost unknown.";
  });
  check("escalation", "Separate Python run", () => {
    assert.deepEqual(input.escalation, {
      passed: true,
      answer: "42",
      escalatedSeats: 1,
      containerCommands: 1,
      containerSeconds: 93.123,
      errors: 0,
      leftovers: 0,
    });
    return "Imported • Python returned 42 in a separate run with 93.123 container seconds.";
  });
  check("inventory", "Shape inventory", () => checkShapes(input));
  check("pin", "Import and article consistency", () => {
    assert.equal(
      createHash("sha256")
        .update(JSON.stringify(input) + "\n")
        .digest("hex"),
      pristine,
    );
    assert.deepEqual(summarize(input), summary);
    return "Local • The saved import matches the reviewed digest and reproduces all twelve article rows.";
  });
  for (const [id, name, damage] of controls)
    check("reject-" + id, name, () => {
      const r = structuredClone(winner()),
        s = structuredClone(find(input.summaries, r.slug, r.seats));
      checkRow(r, s, input.model);
      damage(r, s);
      assert.throws(() => checkRow(r, s, input.model), assert.AssertionError);
      return "Local control • The valid row passed and its corrupted copy was rejected.";
    });
  return checks;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const checks = await audit();
  console.log(JSON.stringify(checks, null, 2));
  if (checks.some((c) => c.status !== "pass")) process.exitCode = 1;
}
