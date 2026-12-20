import test from "node:test";
import assert from "node:assert/strict";
import {
  sets,
  rank,
  parseBallot,
  parseIds,
  matches,
} from "../src/lib/artwork-faceoff.ts";
import { composerShareCollection } from "../src/lib/share-catalogue-asset.ts";
test("ten example sets use distinct public entries", () => {
  const items = composerShareCollection("internet-workshop");
  assert.equal(sets.length, 10);
  for (const [, ...ids] of sets) {
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids)
      assert(
        items.find((i) =>
          i.assetId.startsWith(
            "composer-internet-" + String(id).padStart(2, "0") + "-",
          ),
        ),
      );
  }
});
test("every possible round allocates two points per pair and restores without changing rank", () => {
  for (const n of [2, 3, 4]) {
    const pairs = matches(n);
    assert.equal(
      new Set(pairs.map((a) => a.slice().sort().join(","))).size,
      (n * (n - 1)) / 2,
    );
    for (let x = 0; x < 3 ** pairs.length; x++) {
      const votes = pairs.map(
        ([a, b], i) => [a, b, null][Math.floor(x / 3 ** i) % 3],
      );
      const ballot = JSON.stringify({ key: "set", version: 1, votes });
      assert.deepEqual(parseBallot(ballot, "set", n), votes);
      const results = rank(n, votes);
      assert.equal(
        results.reduce((total, r) => total + r.points, 0),
        2 * pairs.length,
      );
      for (const r of results)
        assert.equal(r.wins, votes.filter((v) => v === r.index).length);
    }
  }
});
test("reject invalid board selections, altered rounds, extra votes and mismatched questions", () => {
  for (const bad of ["a", "a,a", "a,b,c,d,e", "a,.", "a,b/", "a,,b"])
    assert.equal(parseIds(bad), null);
  for (const votes of [[], [2], ["1"], [0, 1], [false]])
    assert.throws(() =>
      parseBallot(JSON.stringify({ version: 1, key: "x", votes }), "x", 2),
    );
  assert.throws(() =>
    parseBallot(JSON.stringify({ version: 1, key: "x", votes: [1] }), "y", 2),
  );
});
