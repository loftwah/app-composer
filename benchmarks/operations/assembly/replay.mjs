import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { melbournePublication } from "../../../src/lib/calendar-day.ts";
import board from "../responsibility/runs.json" with { type: "json" };
import book from "../../../docs/research/2026-12-20/two-team.json" with { type: "json" };
import { run } from "../../suites/responsibility-01.mjs";

const checks = run();
assert.equal(checks.length, 4);
assert.ok(checks.every((c) => c.status === "pass"));
const methods = Object.groupBy(board.runs, (r) => r.method);
const packaging = Object.entries(methods).map(([method, runs]) => {
  const range = runs.map((r) => r.elapsedMs);
  return {
    method,
    completed: runs.length,
    minMs: Math.min(...range),
    maxMs: Math.max(...range),
    browserChecks: runs.flatMap((r) =>
      r.events.filter((e) => e.action === "user-check"),
    ).length,
  };
});
const { comparison: teams, independentReview, export: portable } = book;
assert.ok(
  teams.peerReadDenied && teams.peerUnchanged && teams.lostReplyReconciled,
);
assert.deepEqual(independentReview, {
  pendingWrites: 0,
  selfReview: "refused",
  approvedWrites: 3,
  afterRemoval: "refused",
});
assert.equal(portable.items, 1);
assert.equal(portable.sourceBuild, book.guestbookSource);
const dates = [
  "2027-01-01",
  "2027-04-04",
  "2027-04-05",
  "2027-06-01",
  "2027-10-03",
  "2027-10-04",
  "2028-02-29",
];
const expected = JSON.parse(
  execFileSync(
    "python3",
    [
      "-c",
      `
import sys, json, datetime, zoneinfo, email.utils
zone = zoneinfo.ZoneInfo('Australia/Melbourne')
print(json.dumps([email.utils.format_datetime(datetime.datetime.fromisoformat(day).replace(tzinfo=zone).astimezone(datetime.timezone.utc),usegmt=True) for day in sys.argv[1:]]))
`,
      ...dates,
    ],
    { encoding: "utf8" },
  ),
);
const clocks = Object.entries({
  summer: (d) => new Date(d + "T00:00:00+11:00").toUTCString(),
  intl: (d) => melbournePublication(d, null),
  native: (d) => melbournePublication(d),
}).map(([method, convert]) => ({
  method,
  correct: dates.filter((d, i) => convert(d) === expected[i]).length,
  total: dates.length,
}));
assert.deepEqual(
  clocks.map((c) => c.correct),
  [4, 7, 7],
);
console.log(
  JSON.stringify(
    {
      schema: "assembly-01/1",
      date: "2026-12-20",
      kind: "two recorded local trials and a seven-date replay",
      packaging,
      teams,
      independentReview,
      portable,
      clocks,
    },
    null,
    2,
  ),
);
