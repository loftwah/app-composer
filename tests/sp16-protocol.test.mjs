import { test } from "node:test";
import assert from "node:assert/strict";
import { actions, scope, validCommand } from "../public/sp16/protocol.js";

test("SP-16 only accepts scoped commands with bounded musical values", () => {
  const examples = {
    backings: {},
    talk: { value: 1 },
    band: { value: 0.35 },
    drums: { value: 0.8 },
    click: { value: 0.2 },
    metronome: { value: 1 },
    loop: { value: 0 },
    count_in: { value: 2 },
    take: { value: 8 },
    backing: { value: 3, when: "bar" },
    local_kit: { value: "My kit" },
    set_step: { pad: 1, step: 2, value: 0.8 },
    mode: { value: "cut" },
    level: { pad: 2, value: 0.3 },
    mute: { pad: 2, value: 1 },
    solo: { pad: 0, value: 0 },
    spin_music: { value: "Heavier", when: "winner" },
    export: { value: "wav" },
    pattern: { value: 0, when: "bars", bars: 4 },
    fill: { when: "bar" },
    tempo: { value: 174 },
    swing: { value: 18 },
    hit: { value: 0.9, pad: 15 },
    winner: { value: 4 },
    preset: { value: 12 },
    groove: { value: 13 },
    kit: { value: 8 },
    volume: { value: 0 },
    fade: { value: 0.25, seconds: 8 },
    save: { value: "Friday Night Chaos" },
    effect: { value: "clean" },
  };
  for (const action of actions) {
    const cmd = { action, ...examples[action] };
    assert.ok(validCommand(cmd), action);
    for (const key of ["script", "url", "path", "session", "grants", "record"])
      assert.equal(validCommand({ ...cmd, [key]: true }), false);
  }
  assert.equal(scope("record"), "edit");
  assert.equal(scope("save"), "save");
  assert.equal(scope("winner"), "wheel");
  assert.equal(scope("panic"), "perform");
  assert.equal(scope("state"), "read");
  for (const cmd of [
    { action: "toString" },
    { action: "hit", pad: 16, value: 0.5 },
    { action: "pattern", value: 2, when: "bars" },
    { action: "fill", when: "bar", bars: 8 },
    { action: "volume", value: Infinity },
    { action: "tempo", value: "140" },
    { action: "swing", value: 51 },
    { action: "save", value: "../work" },
    { action: "save", value: "<script>" },
    { action: "record", value: "yes" },
    { action: "fade", value: 1, seconds: 100 },
  ])
    assert.equal(validCommand(cmd), false);
});
