import assert from "node:assert/strict";
import test from "node:test";
import { actions, agentAction, applyAction, caseReceipt, nextAction, reopenCase, reportFor, scenarios, startCase } from "../src/lib/tinnitus-care.mjs";

function run(key, until) {
  let state = startCase(key);
  for (let step = 0; step < 12; step++) {
    const id = agentAction(state);
    if (id === until || !id) return state;
    const next = applyAction(state, id, actions[id][0]);
    assert.notEqual(next, state);
    state = next;
  }
  assert.fail("Agent workflow exceeded its event budget");
}

for (const [key, scenario] of Object.entries(scenarios)) {
  test(`agent finishes and independently reopens the ${key} case`, () => {
    const state = run(key);
    assert.equal(state.phase, 6);
    assert.deepEqual(reopenCase(caseReceipt(state)), state);
    assert.equal(state.events.filter((event) => event.result === "denied").length, scenario.denied ? 1 : 0);
    assert.doesNotMatch(JSON.stringify(caseReceipt(state)), /35 dB|Jules/);
  });
}

test("a cancelled appointment cannot advance and a patient cannot close the clinic step", () => {
  let state = run("cancelled", "agree");
  assert.equal(nextAction(state), "rebook");
  assert.equal(applyAction(state, "rebook", "Patient"), state);
  state = applyAction(state, "agree", "Clinic");
  assert.equal(state.phase, 2);
  assert.equal(state.events.at(-1).result, "denied");
  assert.equal(applyAction(state, "agree", "Clinic"), state);
});

test("unreadable or withdrawn data stays out of the clinic projection", () => {
  const beforeFlag = run("ambiguous", "flag");
  assert.equal(reportFor(beforeFlag, "Clinic").point, undefined);
  const unclear = run("ambiguous", "guess");
  assert.equal(reportFor(unclear, "Clinic").point, undefined);
  assert.deepEqual(reportFor(run("ambiguous"), "Clinic").point, { ear: "Left", frequency: "4 kHz", reading: "35 dB HL" });
  const revoked = run("withdrawn", "forward");
  assert.match(reportFor(revoked, "Clinic").detail, /withdrew/);
  assert.equal(reportFor(run("withdrawn"), "Clinic").point, undefined);
  assert.equal(reportFor(run("standard"), "Reviewer").point, undefined);
});

test("an absent outcome is represented as unknown and the importer rejects edited records", () => {
  const state = run("missing");
  assert.equal(state.events.at(-1).id, "unknown");
  const receipt = caseReceipt(state);
  assert.equal(reopenCase({ ...receipt, patient: "outside data" }), null);
  assert.equal(reopenCase({ ...receipt, actions: ["review"] }), null);
  assert.equal(reopenCase({ ...receipt, actions: ["constructor"] }), null);
  assert.equal(reopenCase({ ...receipt, fictional: false }), null);
});

test("the presentation uses the exact care policy and keeps the withdrawn reading out of the clinic and review", async () => {
  const { buildCareDemo } = await import("../src/lib/tinnitus-care-demo.mjs");
  const [shared, withdrawn, blocked, finished] = buildCareDemo();
  assert.equal(shared.clinic.point.reading, "35 dB HL");
  assert.equal(withdrawn.patient.point.reading, "35 dB HL");
  assert.equal(withdrawn.clinic.point, undefined);
  assert.equal(blocked.events.at(-1).result, "denied");
  assert.equal(finished.clinic.point, undefined);
  assert.equal(finished.phase, 6);
  assert.deepEqual(finished.events.map(({ id }) => id), caseReceipt(run("withdrawn")).actions);
  assert.doesNotMatch(JSON.stringify(finished.events), /35 dB HL/);
});
