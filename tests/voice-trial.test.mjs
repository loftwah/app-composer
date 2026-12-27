import test from "node:test";
import assert from "node:assert/strict";
import { score } from "../labs/talk-to-loftwah/score.mjs";
import example from "../labs/talk-to-loftwah/fixture.json" with { type: "json" };

test("end-to-end, interruption and model times stay separate", () => {
  const result = score(example);
  assert.deepEqual(result.ordinary, {samples: 2, p50Ms: 600, p95Ms: 900});
  assert.equal(result.interruptions.p50Ms, 450);
  assert.equal(result.modelOnly.p50Ms, 100);
  assert.equal(result.unanswered, 1);
  assert.equal(result.creditsPerSuccess, 6);
  assert.equal(result.completionRate, 0.5);
  assert.equal(result.sourceAccuracy, 0.5);
  assert.equal(result.kind, "fixture");
});
test("unknown cost and empty denominators stay unknown", () => {
  const trial = structuredClone(example);
  trial.sessions[1].credits = null;
  assert.equal(score(trial).creditsPerSuccess, null);
  trial.sessions.shift();
  const result = score(trial);
  assert.equal(result.creditsPerSuccess, null);
  assert.equal(result.sourceAccuracy, null);
  assert.equal(result.ordinary.p95Ms, null);
});
test("reject text simulations, duplicates, private fields and invalid timings", () => {
  for (const change of [
    x => x.kind = "simulation", x => x.sessions[1].id = 1,
    x => x.sessions[0].transcript = "private", x => x.sessions[0].turns[0].audibleMs = -1,
    x => x.sessions[0].sources.push("true"), x => x.sessions[0].credits = NaN
  ]) {
    const trial = structuredClone(example);
    change(trial);
    assert.throws(() => score(trial), /Invalid voice trial/);
  }
});
