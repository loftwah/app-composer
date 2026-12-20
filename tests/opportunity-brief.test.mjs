import assert from "node:assert/strict";
import test from "node:test";
import { filterOpportunities, opportunityStatus, opportunityCalendarDates, participationGuide } from "../src/lib/opportunities.ts";
import { opportunityBrief, opportunitySources } from "../src/lib/opportunity-brief.ts";
import { writingBrief, writingDraftLinks } from "../src/lib/writing-desk.ts";

const now = Date.parse("2026-12-20T04:00:00Z");
const find = (query) => filterOpportunities(new URLSearchParams(query), now).matches;
const [twilio] = find("category=challenge&q=Twilio");

test("public guides create valid source-led briefs with two review links", () => {
  const source = {
    ...twilio, needsRecheck: false, url: "https://composer.loftwah.com/opportunities/twilio-voice-ai",
    proof: participationGuide(twilio, now),
  };
  const imported = opportunitySources({ items: [
    source, { ...source, needsRecheck: true }, { ...source, status: "closed" },
    { ...source, proof: null }, { ...source, source: "javascript:alert(1)" },
  ] });
  assert.equal(imported.length, 1);
  assert.ok(!("sourceMarkers" in imported[0]));
  const brief = writingBrief.parse(opportunityBrief(imported[0]));
  assert.deepEqual(writingDraftLinks(brief.evidence).map(link => link.href), [source.url, source.source]);
  assert.equal(brief.outcome, source.proof.next);
  assert.ok(brief.text.includes(source.proof.missing));
});

test("only current, recently checked guides are offered", () => {
  assert.equal(participationGuide({ ...twilio, verifiedOn: "2026-11-19" }, now), null);
  assert.equal(participationGuide({ ...twilio, status: "watch" }, now), null);
  const close = Date.parse(twilio.closesAt);
  assert.equal(opportunityStatus(twilio, close - 1), "open");
  assert.equal(opportunityStatus(twilio, close), "closed");
  assert.equal(participationGuide({ ...twilio, verifiedOn: "2027-01-24" }, close), null);
  assert.deepEqual(opportunityCalendarDates(twilio, close), []);
});

test("a date without an hour sorts among timed deadlines but never creates a calendar time", () => {
  const ids = find("sort=deadline").map(entry => entry.id);
  const voucher = find("region=north-west&q=voucher").find(entry => entry.id === "hume-mentoring-voucher");
  assert.ok(ids.indexOf(twilio.id) < ids.indexOf(voucher.id));
  assert.ok(ids.indexOf(voucher.id) < ids.indexOf("acmd-pitch-2027"));
  assert.equal(opportunityStatus(voucher, Date.parse("2027-01-31T12:59Z")), "open");
  assert.equal(opportunityStatus(voucher, Date.parse("2027-01-31T13:00Z")), "closed");
  assert.deepEqual(opportunityCalendarDates(voucher, now), []);
});
