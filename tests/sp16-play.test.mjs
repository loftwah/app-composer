import test from "node:test";
import assert from "node:assert/strict";
import { placeHits, scoreRound } from "../public/sp16/play.js";
import { fresh, validate } from "../public/sp16/project.js";
test("Grid moves simultaneous hits together, protects other notes and preserves expression", () => {
  const p = fresh(),
    track = p.patterns[0];
  const a = {
      pad: 1,
      step: 0,
      velocity: 0.5,
      repeat: 3,
      chance: 0.7,
      offset: -0.25,
    },
    b = { ...a, pad: 4 };
  track.hits = [a, b, { ...b, step: 2 }];
  assert.equal(placeHits(track, [a, b], -1, true), false);
  assert.equal(placeHits(track, [a, b], 2, true), false);
  assert.equal(placeHits(track, [a, b], 16, false), false);
  assert.equal(track.hits.length, 3);
  track.hits = placeHits(track, [a, b], 1, true);
  assert.equal(track.hits.length, 3);
  assert.deepEqual(track.hits[1], { ...a, step: 1 });
  track.length = 32;
  track.hits = placeHits(track, [a, b], 16, false);
  assert.equal(track.hits.length, 5);
  assert.deepEqual(track.hits.at(-1), { ...b, step: 16 });
  validate(p);
});
test("Practice distinguishes missed, early, late, extra and overplayed ghost notes", () => {
  assert.deepEqual(scoreRound([{}, {}], 0), {
    score: 0,
    missed: 2,
    error: null,
  });
  const notes = [{ delta: 30 }, { delta: -12, velocity: 0.42, ghost: true }];
  assert.deepEqual(scoreRound(notes, 0), { score: 100, missed: 0, error: 21 });
  assert.equal(scoreRound([...notes, {}], 1).score, 50);
  assert.equal(scoreRound([{ delta: 65 }, { delta: -65 }], 0).score, 50);
  notes[1].velocity = 1;
  assert.equal(scoreRound(notes, 0).score, 75);
});
