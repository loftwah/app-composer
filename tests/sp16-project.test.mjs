import { test } from "node:test";
import assert from "node:assert/strict";
import {
  encode,
  decode,
  validate,
  fresh,
  grid,
} from "../public/sp16/project.js";
test("every kit and groove survives a private beat link", async () => {
  for (let i = 0; i < 100; i++) {
    const p = fresh(i);
    const link = await encode(p);
    assert.ok(link.length < 3000);
    assert.deepEqual(await decode(link), p);
  }
});
test("links omit private samples, MIDI, winner and key bindings", async () => {
  const p = fresh();
  p.pads[1] = {
    ...p.pads[1],
    id: "user-" + crypto.randomUUID(),
    name: "Private.wav",
  };
  p.midi[90] = 3;
  p.winner = 14;
  p.keys = grid.split("").reverse().join("");
  const out = await decode(await encode(p));
  assert.equal(out.pads[1].id, "silent");
  assert.equal(out.winner, -1);
  assert.equal(out.keys, grid);
  assert.deepEqual(out.midi, {});
  assert.ok(!JSON.stringify(out).includes("Private"));
});
test("reject invalid or oversized project state before playback", async () => {
  for (const patch of [
    { bpm: 0 },
    { swing: 101 },
    { keys: "ZZZZZZZZZZZZZZZZ" },
    { value: "unknown" },
    { volume: Infinity },
    { midi: { url: 0 } },
    { pattern: 10 },
    { effect: "unknown" },
    { chain: [1, 2, 10] },
  ])
    assert.throws(() => validate({ ...fresh(), ...patch }));
  const p = fresh();
  p.patterns[0].hits.push({ ...p.patterns[0].hits[0] });
  assert.throws(() => validate(p));
  await assert.rejects(decode("a".repeat(17000)));
});
