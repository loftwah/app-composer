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

import { auditTracks } from "../src/lib/explorer-math.ts";
import { parseProjectReport } from "../src/lib/portfolio-report.ts";
test("Reconciliation separates zeros, missing days, distinct totals and mismatches", () => {
  assert.deepEqual(
    auditTracks([
      { ...track, total: 0, values: [0, 0] },
      { ...track, total: null },
      { ...track, values: [1, null] },
      { ...track, key: "browsers" },
      { ...track, total: 1, label: "Wrong total" },
    ]),
    {
      checked: 1,
      missing: 1,
      unavailable: 1,
      distinctTotals: 1,
      issues: ["Wrong total"],
    },
  );
});
test("Only aggregate counts from the Studio producer reach the gallery", () => {
  const project = portfolioProjects.find((p) => p.id === "media-studio");
  const raw = {
    project: project.id,
    schema: "woodhouse.portfolio-analytics/1",
    timezone: "UTC",
    period: { ...period, complete: true },
    coverage: {},
    metrics: [],
    gallery: { video: 26, image: 6, audio: 0, secret: "private" },
  };
  assert.deepEqual(parseProjectReport(raw, project, period).gallery, {
    video: 26,
    image: 6,
    audio: 0,
  });
  raw.gallery.video = -1;
  assert.equal(parseProjectReport(raw, project, period).gallery, undefined);
});

test("Public snapshots isolate date ranges and releases and recover from incomplete feeds", async (t) => {
  const { explore } = await import("../src/lib/activity-explorer.ts");
  const original = globalThis.caches;
  const store = new Map();
  globalThis.caches = { open: async (name) => ({
    match: async (key) => store.get(name + key.url)?.clone(),
    put: async (key, response) => store.set(name + key.url, response),
  }) };
  t.after(() => { globalThis.caches = original; });
  let reads = 0;
  let offline = false;
  t.mock.method(globalThis, "fetch", async (url) => {
    const { origin, searchParams } = new URL(url);
    const project = portfolioProjects.find((p) => p.endpoint &&
      new URL(p.endpoint).origin === origin &&
      new URL(p.endpoint).searchParams.get("project") === searchParams.get("project"));
    if (!project || !searchParams.has("from")) return Response.json([]);
    reads++;
    if (offline) throw Error("offline");
    return Response.json({
      schema: "woodhouse.portfolio-analytics/1", project: project.id, timezone: "UTC",
      period: { from: searchParams.get("from"), to: searchParams.get("to"), days: 7, complete: true },
      coverage: {}, metrics: [],
    });
  });
  const db = { prepare: () => ({ bind: () => ({ all: async () => ({ success: true, results: [] }) }) }) };
  const first = await explore(period, db, "a", "fixture-only");
  assert.ok(reads > 0);
  const initialReads = reads;
  const second = await explore(period, db, "a");
  assert.equal(second.generated, first.generated);
  assert.equal(reads, initialReads);
  const saved = [...store.entries()].find(([key]) => key.startsWith("public-explorer"));
  assert.equal(saved[1].headers.get("cache-control"), "public, max-age=60");
  assert.ok(!(await saved[1].clone().text()).includes("fixture-only"));
  await explore(period, db, "b");
  assert.equal(reads, initialReads * 2);
  offline = true;
  const other = { from: "2026-11-01", to: "2026-11-07", days: 7 };
  await explore(other, db, "b");
  offline = false;
  await explore(other, db, "b");
  assert.equal(reads, initialReads * 4);
});
