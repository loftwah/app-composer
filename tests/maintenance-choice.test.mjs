import test from "node:test";
import assert from "node:assert/strict";
import { handoff, validateSpec } from "../src/lib/spec.mjs";
import { selectedSources } from "../src/lib/app-settings.mjs";

const valid = (patch = {}) => ({
  version: 2,
  preset: "composition",
  sources: selectedSources(["guestbook", "showcase"]),
  config: {
    title: "A fictional corner",
    intro: "Only synthetic fixtures",
    theme: "daylight",
    layout: "grid",
  },
  privacy: "review-first",
  cards: [],
  deployment: { mode: "preview", hostname: "" },
  decisions: {},
  ...patch,
});

test("older specifications without a maintenance choice stay valid and unchanged", () => {
  const spec = validateSpec(valid());
  assert.equal(Object.hasOwn(spec, "maintenance"), false);
  assert.doesNotMatch(handoff(spec), /Optional maintenance task/);
});

test("a chosen task keeps its stable id, revision and assessment scope", () => {
  const spec = validateSpec(
    valid({ maintenance: { task: "health", scope: "assess", revision: 1 } }),
  );
  assert.deepEqual(spec.maintenance, {
    task: "health",
    scope: "assess",
    revision: 1,
  });
  const text = handoff(spec);
  assert.match(text, /Check my app for problems/);
  assert.match(text, /task `health`, revision 1, scope assess and report only/);
  assert.match(text, /https:\/\/composer\.loftwah\.com\/prompts#health/);
  assert.match(text, /A saved choice is not an execution/);
  // The scope default is assessment; no edit or schedule authority is inferred.
  assert.doesNotMatch(text, /automatically (edit|deploy|schedule)/i);
});

test("unknown tasks, scopes and revisions are refused rather than guessed", () => {
  for (const maintenance of [
    { task: ["costs"], scope: "assess", revision: 1 },
    { task: "deploy-everything", scope: "assess", revision: 1 },
    { task: "health", scope: "auto-merge", revision: 1 },
    { task: "health", scope: "assess", revision: 2 },
    { task: "health", scope: "assess", revision: 1, owner: "someone" },
    { task: "health", scope: "assess", revision: 1, schedule: "weekly" },
  ])
    assert.throws(() => validateSpec(valid({ maintenance })));
});

test("costs survives export and re-import without adding billing scope", () => {
  const spec = validateSpec(valid({ maintenance: { task: "costs" } }));
  assert.deepEqual(spec.maintenance, {
    task: "costs",
    scope: "assess",
    revision: 1,
  });
  assert.deepEqual(validateSpec(JSON.parse(JSON.stringify(spec))), spec);
  assert.match(handoff(spec), /prompts#costs/);
  assert.throws(() =>
    validateSpec(
      valid({ maintenance: { task: "costs", scope: "change-plan" } }),
    ),
  );
});

test("a visitor check travels with its health task without credentials or a target override", () => {
  for (const journey of ["postcard-form/v1", "enquiry/v1"]) {
    const spec = validateSpec(valid({ maintenance: { task: "health", journey } }));
    assert.deepEqual(validateSpec(JSON.parse(JSON.stringify(spec))), spec);
    assert.match(handoff(spec), /one on-demand sample within 15 minutes/);
    assert.throws(() => validateSpec(valid({maintenance:{task:"costs",journey}})));
  }
  for (const journey of ["postcard-form/v2", "constructor", { target: "foreign" }, null, ""])
    assert.throws(() => validateSpec(valid({maintenance:{task:"health",journey}})));
});
