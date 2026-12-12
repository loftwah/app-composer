import test from "node:test";
import assert from "node:assert/strict";
import { parseMusic, trackFor } from "../src/lib/activity-explorer.ts";
import { summarize, exportSeries } from "../src/lib/explorer-math.ts";
import { portfolioProjects } from "../src/lib/portfolio-projects.ts";

const period = { from: "2026-11-08", to: "2026-11-14", days: 7 };
const metric = {
  key: "listening_seconds",
  label: "Time",
  unit: "seconds",
  definition: "Time played",
  quality: "exact",
  value: 21,
  days: [0, 1, 2, 3, 4, 5, 6].map((value) => ({ value })),
};
const feed = { metrics: [metric], comparableFrom: "2026-10-01" };
const track = trackFor("loftwahfm", "LoftwahFM", metric, feed, feed, period);
test("A zoomed range uses the corresponding prior days and preserves zero", () => {
  const s = summarize(track, 0, 3);
  assert.equal(s.total, 6);
  assert.equal(s.prior, 6);
  assert.equal(s.change, 0);
  assert.equal(s.mean, 1.5);
  assert.equal(s.median, 1.5);
  assert.equal(s.peakIndex, 3);
  assert.equal(s.active, 3);
  assert.equal(s.count, 4);
  assert.match(
    exportSeries([track], period.from, 0, 1),
    /2026-11-08,loftwahfm,listening_seconds,seconds,0,exact,false,false,2026-11-01,0/,
  );
});
test("No invented totals for gaps or distinct browser subsets", () => {
  const missing = {
    ...track,
    values: [0, null, 4, 3],
    prior: [],
    previous: null,
  };
  assert.equal(summarize(missing, 0, 2).total, null);
  assert.equal(summarize(missing, 0, 2).mean, 2);
  assert.equal(summarize(missing, 0, 2).change, null);
  assert.equal(summarize({ ...track, key: "browsers" }, 0, 3).total, null);
  assert.equal(
    trackFor("x", "x", { ...metric, quality: "partial" }, feed, feed, period)
      .previous,
    null,
  );
});
test("Music reports keep production aggregates and reject invalid rows and windows", () => {
  const raw = {
    ok: true,
    days: 30,
    rows: [
      { env: "production", hour: 0, listenerSessions: 12, engagedSessions: 0 },
      { env: "development", hour: 3, listenerSessions: 9 },
    ],
  };
  assert.deepEqual(parseMusic("Hours", raw, 30), [
    { label: "00:00", detail: "", value: 12, other: 0 },
  ]);
  assert.deepEqual(parseMusic("Hours", raw, 7), []);
  assert.deepEqual(
    parseMusic(
      "Tracks",
      {
        ...raw,
        rows: [
          { trackFile: "<bad>", starts: 5 },
          { trackFile: "ok", starts: -1 },
        ],
      },
      30,
    ),
    [],
  );
});
test("Registered producers include engagement, mode and discovery data", () => {
  for (const [id, key] of [
    ["protocol-11", "active_seconds_journey"],
    ["woodhouse", "referral_bubbles"],
    ["fighter", "visits"],
    ["bubbles", "returning_browsers"],
  ]) {
    assert(portfolioProjects.find((p) => p.id === id).measures.includes(key));
  }
});
