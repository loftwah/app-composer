import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Engine, sequence } from "../public/sp16/audio.js";
import { fresh, validate } from "../public/sp16/project.js";
import { parseMP, parseMidi, convert, toMP } from "../public/sp16/transfer.js";
const drums = [36, 38, 42, 46, 39, 37, 45, 50, 56, 70, 49, 51, 35, 75, 76, 81];
const linear = Array.from({ length: 16 }, (_, i) => 36 + i);
const fixture = "public/drum-machines/daw/Four-bars";
test("48 article events go through MIDI and Dusty 12 without moving a hit", () => {
  const p = validate(JSON.parse(readFileSync(fixture + ".json")));
  const f = parseMidi(readFileSync(fixture + ".mid"));
  const expected = sequence(p).list.map((h) => [h.time, h.index, h.velocity]);
  assert.equal(expected.length, 48);
  assert.equal(Math.round(f.bpm), 92);
  assert.deepEqual(
    convert(f.tracks.get("1 / 10"), drums).pattern.hits.map((h) => [
      h.step,
      h.pad,
      h.velocity,
    ]),
    expected,
  );
  const mp = toMP(p);
  assert.deepEqual(parseMP(mp).tracks.get("1").notes, expected);
  assert.deepEqual(mp.clips, {});
  assert.equal(mp.list[0].tracks[0].notes[1][1], 2);
});
for (const map of [linear, drums, linear.toReversed()])
  test(
    "16 pads, snare " + map[1] + ", chord, swing, roll and final step",
    async () => {
      const p = fresh();
      p.swing = 20;
      p.patterns[0] = {
        length: 16,
        hits: linear.map((_, pad) => ({
          step: pad === 1 ? 0 : pad,
          pad,
          velocity: (75 + pad) / 127,
          offset: 0,
          chance: 1,
          repeat: pad === 4 ? 3 : 1,
        })),
      };
      const bytes = new Uint8Array(
        await new Engine(() => p).exportMidi(map, 5).arrayBuffer(),
      );
      const track = parseMidi(bytes).tracks.get("1 / 5");
      const { pattern, lost } = convert(track, map);
      assert.equal(lost, 0);
      assert.equal(pattern.hits.length, 16);
      const copy = structuredClone(p);
      copy.patterns[0] = pattern;
      copy.swing = 0;
      const events = (x) =>
        sequence(validate(x)).list.map((h) => [
          h.index,
          Math.round(h.time * 120),
          Math.round(h.velocity * 127),
        ]);
      assert.deepEqual(events(copy), events(p));
      assert.equal(
        toMP(p).list[0].tracks[0].notes.find((n) => n[1] === 1)[2],
        87 / 127,
      );
      for (let i = 0; i < bytes.length; i++)
        assert.throws(() => parseMidi(bytes.slice(0, i)));
    },
  );
