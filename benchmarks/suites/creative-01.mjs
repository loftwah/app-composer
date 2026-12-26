import assert from "node:assert/strict";
import pilot from "../creative-production/creative-01.json" with { type: "json" };
import { check } from "./_checks.mjs";

export const id = "creative-01";
export const name = "Two cuts, one brief";

const hex = (value) => assert.match(value, /^[a-f0-9]{64}$/);
function verify(rows) {
  const expected = {
    AD: [360, 720, 1280],
    CONTINUITY: [528, 1280, 720],
    MOTION: [288, 720, 1280],
  };
  const keys = Object.keys(expected).flatMap((group) =>
    ["A1", "A2", "B1", "B2"].map((take) => group + "/" + take),
  );
  assert.deepEqual(
    rows.map((r) => r.case + "/" + r.take).sort(),
    [...keys, "SPECIAL/A1", "FIX/A1"].sort(),
  );
  const videos = [];
  for (const row of rows) {
    assert.deepEqual(
      [row.frames, row.width, row.height],
      expected[row.case] ?? expected.MOTION,
    );
    assert(
      Number.isInteger(row.seconds) && row.seconds > 0 && row.seconds <= 1200,
    );
    assert.equal(row.files.length, row.case === "AD" ? 4 : 2);
    [row.source, row.archive, row.pcm, ...row.files].forEach(hex);
    videos.push(...row.files.slice(0, 2));
  }
  assert.equal(new Set(videos).size, videos.length);
  assert.equal(new Set(rows.map((r) => r.archive)).size, rows.length);
}

export function run() {
  return [
    check("pairs", "Check both revisions and each project handoff", () => {
      assert.equal(pilot.version, 2);
      hex(pilot.freeze);
      hex(pilot.inputs);
      verify(pilot.rows);
      return "Twelve core pairs and two follow-ups have distinct film and archive fingerprints. The measurement file records audio shared within each pair.";
    }),
    check("faults", "Count missed faults and false alarms separately", () => {
      assert.equal(pilot.qc.length, 16);
      for (const name of [
        "wrong copy",
        "changed product",
        "missing return",
        "clipping",
        "sync",
        "stale reference",
        "flattened",
        "unsupported claim",
      ]) {
        const pair = pilot.qc.filter((row) => row.condition === name);
        assert.equal(pair.length, 2);
        assert.equal(pair.filter((row) => row.seeded === true).length, 1);
        for (const row of pair) assert.equal(row.flags.length > 0, row.seeded);
      }
      return "Eight seeded faults raised flags. Eight clean controls raised none. A changed audio fingerprint can flag an offset but cannot diagnose its cause.";
    }),
    check("scope", "Refuse missing cases and reused exports", () => {
      assert.throws(() => verify(pilot.rows.slice(1)), assert.AssertionError);
      const changed = structuredClone(pilot.rows);
      changed[0].files[1] = changed[0].files[0];
      assert.throws(() => verify(changed), assert.AssertionError);
      return "An incomplete set and a duplicate export both fail. Craft and human acceptance are outside this replay.";
    }),
  ];
}
