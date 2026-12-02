import { test } from "node:test";
import assert from "node:assert/strict";
import { appointmentHandoff, appointmentNote, choices, frequencies, scenarios } from "../src/lib/tinnitus-lab.mjs";

test("every allowed choice produces a labelled fictional note and no guessed diagnosis", () => {
  for (const scenario of scenarios) {
    for (const character of choices.character) {
      for (const priority of choices.priority) {
        for (const comfort of choices.comfort) {
          const result = appointmentNote(scenario, { character, priority, comfort });
          assert.ok(result.startsWith("Tinnitus Lab · fictional example\n"));
          assert.ok(result.includes(scenario.name) && result.includes("Question to discuss:"));
          assert.equal(result.includes("Sound description:"), character !== "Skip");
          assert.equal(result.includes("Daily-life priority:"), priority !== "Skip");
          assert.equal(result.includes("Sound comfort:"), comfort !== "Skip");
          assert.doesNotMatch(result, /diagnosis|treatment prescribed|dB HL/i);
        }
      }
    }
  }
});

test("unrecognised observations do not reach the exported note", () => {
  const result = appointmentNote(scenarios[0], { character: "untrusted text", priority: "constructor" });
  assert.doesNotMatch(result, /untrusted text|constructor/);
  assert.ok(result.includes("What would be helpful to cover in this appointment?"));
});

test("hearing reports keep missing and measured values distinct", () => {
  assert.equal(scenarios.filter(({ chart }) => chart === null).length, 1);
  for (const { chart, diary } of scenarios) {
    assert.ok(diary.includes(null));
    if (chart) {
      assert.equal(chart.left.length, frequencies.length);
      assert.equal(chart.right.length, frequencies.length);
    }
  }
});

test("silent hearing replay draws bounded example levels after fictional button presses", async () => {
  const { exampleTrials, nextDemoLevel, recordDemoResponse, replayLength } = await import("../src/lib/tinnitus-hearing-replay.mjs");
  let trace = recordDemoResponse([], true);
  assert.equal(trace[0].level, 30);
  assert.equal(nextDemoLevel(trace), 20);
  trace = recordDemoResponse(trace, false);
  assert.equal(nextDemoLevel(trace), 25);
  for (const ear of ["left", "right"]) {
    for (const frequency of [500, 1000, 4000]) {
      const sample = exampleTrials(ear, frequency);
      assert.equal(sample.length, replayLength);
      assert.ok(sample.every(({ level }) => level >= 5 && level <= 65));
      assert.equal(recordDemoResponse(sample, true), sample);
    }
  }
  assert.notDeepEqual(exampleTrials("left", 4000), exampleTrials("right", 4000));
  assert.deepEqual(exampleTrials("unspecified", 500), []);
});

test("a handoff never includes omitted observations or a question derived from a withheld priority", () => {
  const scenario = scenarios[0];
  assert.deepEqual(appointmentHandoff(scenario, new Set(["priority", "question"])), {
    hasDetails: true,
    text: "Tinnitus Lab · fictional example\n\nDaily-life priority: Sleep\nQuestion to discuss: What support is available if tinnitus is disrupting sleep?",
  });
  const questionOnly = appointmentHandoff(scenario, new Set(["question"]));
  assert.match(questionOnly.text, /What would be helpful to cover in this appointment/);
  assert.doesNotMatch(questionOnly.text, /sleep|ringing|bedtime/i);
  assert.equal(appointmentHandoff({ character: "Skip" }, new Set(["character"])).hasDetails, false);
});
