import assert from "node:assert/strict";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import loops from "../src/data/drum-machine-loops.json" with { type: "json" };
import { beatRows } from "../src/lib/drum-pattern.mjs";
import { machines } from "../src/lib/drum-machines.mjs";

test("the practice chart matches every hit in the editable Spin sequence", () => {
  const data = new URLSearchParams(new URL(loops.sp16).hash.slice(1)).get("beat");
  const beat = JSON.parse(gunzipSync(Buffer.from(data, "base64url")));
  const pattern = beat.patterns[beat.pattern];
  assert.equal(beat.bpm, 92);
  assert.equal(pattern.length, 64);
  assert.equal(pattern.hits.length, beatRows.flatMap(row => row.steps).length);
  for (const [index, row] of beatRows.entries()) {
    const pad = beat.pads.findIndex(p => p.name === row.sound);
    assert.equal(beat.keys[pad], machines[1].keys[index]);
    assert.deepEqual(pattern.hits.filter(hit => hit.pad === pad).map(hit => hit.step), row.steps);
  }
});
