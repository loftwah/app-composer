import assert from "node:assert/strict";
import receipt from "../creative-production/motion-edit-01.json" with { type: "json" };
import { check } from "./_checks.mjs";

export const id = "motion-edit-01";
export const name = "A title change and half a second of reading time";

function inputs(record) {
  assert.deepEqual(
    record.rows.map((r) => r.lane + r.revision),
    ["a1", "a2", "b1", "b2"],
  );
  assert.deepEqual([record.width, record.height], [720, 1280]);
  assert.deepEqual(record.previewFrames, [0, 96, 174, 204, 348, 516]);
  const { assets, pcm } = record.rows[0];
  for (const row of record.rows) {
    for (const key of ["assets", "source", "plan", "file", "pcm"])
      assert.match(row[key], /^[a-f0-9]{64}$/);
    assert.deepEqual(
      [row.assets, row.pcm, row.frames, row.fps, row.taps],
      [assets, pcm, 528, 24, [162, 306]],
    );
    assert.equal(row.previewMAE.length, record.previewFrames.length);
    assert(row.previewMAE.every((v) => Number.isFinite(v) && v >= 0 && v < 3));
  }
}

function edits({ rows }) {
  for (const key of ["source", "plan", "file"])
    assert.equal(new Set(rows.map((r) => r[key])).size, 4);
  for (const r of rows) {
    assert.deepEqual(r.cues, [
      0,
      72,
      r.revision === 1 ? 168 : 180,
      240,
      312,
      384,
      456,
    ]);
    if (r.revision === 1) continue;
    // The second treatment includes a ten-frame focus transition at the reveal.
    assert.deepEqual(r.changedRanges, [
      [0, 71],
      [168, r.lane === "b" ? 183 : 179],
    ]);
    assert(
      Number.isFinite(r.maxOutside) && r.maxOutside >= 0 && r.maxOutside < 1,
    );
  }
}

function recovery({ rows }) {
  for (const r of rows.filter((x) => x.revision === 2)) {
    assert.match(r.reopened, /^[a-f0-9]{64}$/);
    assert.equal(r.reopened, r.file);
  }
}

export function run() {
  return [
    check("inputs", "Match the inputs, sound and six preview points", () => {
      inputs(receipt);
      return "Four exports share the same asset and decoded audio hashes. Each preview sample differs by less than three RGB levels on average.";
    }),
    check("edit", "Keep changes inside the title and reveal", () => {
      edits(receipt);
      return "Both reveals move from frame 168 to 180. The second cut also moves the focus transition. No other measured change exceeds one RGB level on average.";
    }),
    check("restore", "Compare the recovered exports", () => {
      recovery(receipt);
      return "Both recovered exports match the SHA-256 of their respective revisions.";
    }),
    check("controls", "Reject unrelated changes", () => {
      const broken = (edit) => {
        const copy = structuredClone(receipt);
        edit(copy.rows[3]);
        return copy;
      };
      assert.throws(
        () => inputs(broken((r) => r.taps[1]++)),
        assert.AssertionError,
      );
      assert.throws(
        () => edits(broken((r) => r.cues[4]++)),
        assert.AssertionError,
      );
      assert.throws(
        () => edits(broken((r) => r.changedRanges.push([400, 401]))),
        assert.AssertionError,
      );
      assert.throws(
        () => recovery(broken((r) => (r.reopened = receipt.rows[2].file))),
        assert.AssertionError,
      );
      return "A late tap, a shifted later cut, a stray change and a recovered file from the wrong revision all fail.";
    }),
  ];
}
