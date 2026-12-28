import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replay, series, browsers } from "../src/lib/spin-windows.ts";
import { windowsPerformance } from "../src/lib/windows-performance-decision.ts";

test("Six Windows samples share the release and preserve the expected export", () => {
  assert.equal(replay.revision, "c640e78dadf312bdb6a7078887aa8a33dd069286");
  const runs = replay.windows.runs;
  assert.equal(runs.length, 6);
  runs.forEach((r, i) => {
    assert.equal(r.rev, replay.revision);
    assert.equal(r.channel, i % 2 ? "chrome" : "msedge");
    assert.equal(r.version, browsers[i % 2].version);
    assert.equal(r.reopened, true);
    assert.equal(r.bytes, 1506485);
  });
  assert.deepEqual(
    browsers.map((b) => b.measures.slice(0, 2).map((m) => m.median)),
    [
      [519, 96],
      [528, 91],
    ],
  );
  assert.deepEqual(browsers[1].measures[1].values, [91, 81, 159]);
  assert.equal(
    new URL(replay.decision).searchParams.get("id"),
    windowsPerformance.id,
  );
  assert.equal(windowsPerformance.recommendation, undefined);
});
test("Identical alternating Mac commands cannot supply a Windows verdict", () => {
  const { status, check, paired } = replay.control;
  assert.equal(status.valid, false);
  assert.equal(check.passed, true);
  assert.equal(paired.args.flags.aa, "true");
  assert.equal(paired.args.flags.head, check.args.flags.head);
  assert.equal(paired.env.strobe, "0.44.1");
  assert.equal(series.blocks.map((b) => b.variant[0]).join(""), "bhhbbhhbbh");
  for (const x of [series.primary, ...series.descriptive]) {
    for (const side of ["base", "head"]) {
      const values = series.blocks
        .filter((b) => b.variant === side)
        .map((b) => b.values[x.metric])
        .sort((a, b) => a - b);
      assert.equal(values.length, 5);
      assert.equal(values[2], x[side]);
    }
  }
  assert.ok(series.primary.lo < 0 && series.primary.hi > 0);
  assert.equal(series.primary.confidence, 0.9375);
  assert.equal(series.primary.verdict_kind, "underpowered");
  assert.equal(replay.outcome, "inconclusive");
  assert.doesNotMatch(
    JSON.stringify(replay),
    /\/Users\/|\/home\/|\/tmp\/|Bearer\s|ghp_|github_pat_|C:\\\\Users/i,
  );
  const src = readFileSync("benchmarks/spin-windows/sources.md", "utf8");
  assert.equal(
    new Set(src.match(/https:\/\/github.com\/[^\s()]+\/pull\/\d+\/files/g))
      .size,
    55,
  );
});
