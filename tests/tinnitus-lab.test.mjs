import { test } from "node:test";
import assert from "node:assert/strict";
import { appointmentNote, choices, frequencies, scenarios } from "../src/lib/tinnitus-lab.mjs";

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
