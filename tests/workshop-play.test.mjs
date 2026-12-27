import { test } from "node:test";
import assert from "node:assert/strict";
import { bouts, readDeck, remix, tally } from "../src/lib/arcade-wars.ts";
import { ideas, exampleIndex, plan } from "../src/lib/workshop-projects.ts";
test("a challenge carries five distinct known prompts only", () => {
  assert.equal(readDeck("?v1=lkjih"), "lkjih");
  for (const bad of [
    "abcda",
    "abcdfg",
    "abcdf&answer=b",
    "zzzzz",
    "abcdef",
    "abcdz",
    "bcdef&v1=abcde",
  ])
    assert.equal(readDeck("?v1=" + bad), "abcde");
  for (let n = 0; n < 100; n++) {
    const fresh = remix("abcde");
    assert.equal(readDeck("?v1=" + fresh), fresh);
    assert.doesNotMatch(fresh, /[abcde]/);
  }
  assert.equal(bouts.length, 12);
});
test("predictions score against the other player, regardless of personal picks", () => {
  for (let i = 0; i < 16; i++) {
    const [a, b, c, d] = i.toString(2).padStart(4, "0").split("").map(Number);
    assert.deepEqual(
      tally([...Array(5).fill([a, b]).flat(), ...Array(5).fill([c, d]).flat()])
        .points,
      [b === c ? 5 : 0, d === a ? 5 : 0],
    );
  }
  assert.throws(() => tally([]));
});
test("ten blank challenges and every complete budget split", () => {
  assert.equal(ideas.length, 10);
  ideas.forEach((_, i) => assert.equal(exampleIndex("?v1=" + i), i));
  assert.equal(exampleIndex("?v1=2&secret=x"), 0);
  for (let a = 0; a <= 10; a++)
    for (let b = 0; b <= 10 - a; b++) {
      const units = [a, b, 10 - a - b];
      assert.match(plan("time", units), /weeks/);
      assert.match(plan("money", units), /million/);
    }
  for (const bad of [[10, -1, 1], [5.5, 4.5, 0], [1, 0, 0], []])
    assert.throws(() => plan("money", bad));
});
