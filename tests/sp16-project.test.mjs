import { test } from "node:test";
import assert from "node:assert/strict";
import {
  arrangeBar,
  encode,
  decode,
  validate,
  fresh,
  grid,
} from "../public/sp16/project.js";
test("every kit and groove survives a private beat link", async () => {
  for (let i = 0; i < 112; i++) {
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

test("Previous beats acquire safe monitor and section defaults", () => {
  const old = fresh();
  for (const key of ["talkLevel", "talkFade", "bandStart", "bandBars"])
    delete old[key];
  assert.equal(validate(old).talkLevel, 0.22);
  assert.equal(old.bandStart, 0);
  const section = { ...old, backing: 3, bandStart: 12, bandBars: 4 };
  validate(section);
  for (const changes of [
    { bandStart: -1 },
    { bandBars: 5 },
    { bandBars: 0 },
    { talkFade: 9 },
    { talkLevel: 1.1 },
    { backing: 999 },
  ])
    assert.throws(() => validate({ ...section, ...changes }));
});

test("SP-16 spread and rotation isolate a single pad and bar", () => {
  const brush = { velocity: 0.64, chance: 0.8, repeat: 3, offset: 0.07 };
  const original = [
    { pad: 0, step: 0, ...brush },
    { pad: 1, step: 21, ...brush },
    { pad: 0, step: 22, ...brush },
  ];
  const track = { length: 32, hits: original };
  for (let count = 1; count <= 16; count++) {
    const hits = arrangeBar(track, 0, 1, "spread", count, brush);
    assert.deepEqual(hits.slice(0, 2), original.slice(0, 2));
    const row = hits.slice(2);
    assert.equal(row.length, count);
    assert.equal(new Set(row.map((h) => h.step)).size, count);
    const gaps = row.map((h, i) => (row[i + 1]?.step ?? 32) - h.step);
    assert(Math.max(...gaps) - Math.min(...gaps) <= 1);
    const earlier = arrangeBar({ ...track, hits }, 0, 1, "earlier");
    assert.equal(earlier[2].step, 31);
    assert.deepEqual(
      arrangeBar({ ...track, hits: earlier }, 0, 1, "later"),
      hits,
    );
  }
  assert.throws(() => arrangeBar(track, 0, 2, "spread", 1, brush));
  assert.throws(() => arrangeBar(track, 0, 0, "spread", 17, brush));
});
