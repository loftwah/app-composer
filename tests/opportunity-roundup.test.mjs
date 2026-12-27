import test from "node:test";
import assert from "node:assert/strict";
import { opportunityRoundup } from "../src/lib/opportunity-roundup.ts";
const read = (query, date = "2026-12-27") =>
  opportunityRoundup(new URLSearchParams(query), Date.parse(date));
test("Only feed filters enter public captions and image URLs", () => {
  const edition = read(
    "q=fictional&category=funding&region=melbourne&analytics=off&qa=private",
  );
  assert.equal(
    edition.card.url,
    "https://composer.loftwah.com/opportunities/roundup?region=melbourne&category=funding",
  );
  assert.equal(edition.items.length, 1);
  assert.match(edition.card.caption, /ACMD Pitch 2027/);
  assert.doesNotMatch(
    JSON.stringify(edition.card) + edition.path,
    /fictional|private|analytics/,
  );
  assert.equal(read("").items.length, 2);
  assert.equal(
    read("region=melbourne", "2027-02-16").card.label,
    "Needs recheck",
  );
});
test("A missing, mixed or unrecognised region never falls back to the full roundup", () => {
  for (const query of [
    "region=nope",
    "region=watch",
    "region=melbourne&region=australia",
    "category=__proto__",
    "category=",
  ])
    assert.equal(read(query), null);
});
