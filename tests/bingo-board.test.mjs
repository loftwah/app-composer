import assert from "node:assert/strict";
import test from "node:test";
import { readBingo, writeBingo, shuffleBingo, validPhrases } from "../src/lib/bingo-board.ts";

const phrases = Array.from({length:24}, (_, i) => "Idea " + (i + 1));
test("a template has only the visible phrases and a game restores even zero marks", () => {
  const template = writeBingo({ phrases, byline: "untitled", draft: "unfinished" });
  assert.deepEqual(JSON.parse(template), { schema: "composer.bingo/1", phrases });
  assert.deepEqual(readBingo(template), { phrases });
  for (const marks of [[], [0, 1, 2, 3, 4], [0, 24, 11, 13]]) {
    assert.deepEqual(readBingo(writeBingo({ phrases, marks })), { phrases, marks });
  }
});

test("decline malformed templates and impossible game states without truncating", () => {
  const base = JSON.parse(writeBingo({phrases}));
  for (const changes of [{schema:1}, {byline:"private"}, {marks:null}, {marks:[12]}, {marks:[25]},
    {marks:[-1]}, {marks:["3"]}, {marks:[1.2]}, {marks:[2,2]}, {phrases:phrases.slice(1)}]) {
    assert.equal(readBingo(JSON.stringify({...base, ...changes})), null);
  }
  for (const cell of ["", phrases[1], null, 1, "a\nb", " a ", "a".repeat(43)]) {
    assert.equal(validPhrases([cell,...phrases.slice(1)]), false);
  }
  assert.equal(readBingo(" ".repeat(8192) + JSON.stringify(base)), null);
  assert.equal(readBingo("broken"), null);
});

test("shuffle gives a different playable order without changing the original", () => {
  const copy = phrases.slice();
  const mixed = shuffleBingo(copy, () => 0);
  assert.deepEqual(copy, phrases);
  assert.notDeepEqual(mixed, phrases);
  assert.deepEqual(mixed.toSorted(), phrases.toSorted());
});
