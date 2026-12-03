import assert from "node:assert/strict";
import test from "node:test";
import { readSignalRoom, signalPageQuery, signalQuery, signalReadingSelection, signalSelection } from "../src/lib/signal-room.ts";

import { signalReadingPath } from "../src/lib/signal-reading.mjs";

const now = Date.parse("2026-12-03T12:00:00Z");
const week = { from: "2026-11-26", to: "2026-12-02" };

test("Signal Room bounds the same project and range for browser, API and MCP", () => {
  assert.deepEqual(signalSelection({}, now).period, signalSelection(week, now).period);
  assert.equal(signalSelection({ ...week, project: "bubbles" }, now).project, "bubbles");
  for (const project of ["protocol-11", "fighter", "shoalshot"]) {
    assert.equal(signalReadingSelection({ ...week, project, metric: "game_completions", date: week.from }, now)?.project, project);
  }
  assert.equal(signalSelection({ ...week, project: "private-project" }, now), null);
  assert.equal(signalSelection({ ...week, to: "2026-12-03" }, now), null);
  assert.equal(signalSelection({ ...week, from: "2026-11-27" }, now), null);
  assert.equal(signalSelection({ from: week.from }, now), null);
  assert.equal(signalQuery(new URLSearchParams("project=bubbles&project=foilbury")), null);
});

test("Signal Room retains zero, missing observations, evidence and producer provenance", async () => {
  const selection = signalSelection({ project: "app-composer", ...week }, now);
  const metric = { key: "app_opens", value: 0, quality: "bounded", days: [
    { date: week.from, value: 0, capped: false, partial: false },
    { date: "2026-11-27", value: null, capped: false, partial: false },
  ] };
  const report = await readSignalRoom(selection, {}, "release", async (config, period) => {
    assert.deepEqual(config.measures, ["app_opens", "inspection_completed"]);
    assert.equal(period.from, week.from);
    return { metrics: [metric], revision: "producer-sha", limitations: ["Recorded events."] };
  });
  assert.equal(report.status, "reported");
  assert.deepEqual(report.metrics, [metric]);
  assert.equal(report.source.revision, "producer-sha");
  assert.equal(report.deliveryNotes[0].date, week.to);
  const missing = await readSignalRoom(selection, {}, "release", async () => null);
  assert.equal(missing.status, "unavailable");
  assert.deepEqual(missing.metrics, []);
});

test("reading links restore the exact public measure and UTC day without widening the week API", () => {
  const reading = { project: "loftwahfm", ...week, metric: "listening_seconds", date: "2026-11-27" };
  const url = new URL(signalReadingPath(reading.project, week, reading.metric, reading.date), "https://composer.loftwah.com");
  const expected = { project: reading.project, period: { ...week, days: 7 }, metric: reading.metric, date: reading.date };
  assert.deepEqual(signalPageQuery(url.searchParams, now), expected);
  assert.deepEqual(signalReadingSelection(reading, now), expected);
  assert.equal(signalQuery(url.searchParams), null);

  for (const patch of [
    { metric: "game_starts" }, { date: "2026-11-31" }, { date: "2026-11-25" },
    { date: "2026-12-03" }, { project: "private-project" },
  ]) assert.equal(signalReadingSelection({ ...reading, ...patch }, now), null);
  url.searchParams.append("date", reading.date);
  assert.equal(signalPageQuery(url.searchParams, now), null);
});
