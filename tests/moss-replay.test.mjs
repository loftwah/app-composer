import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMossReceipt, localReplayCounts, mossSource, mossHandoff } from "../src/lib/moss-replay.ts";
const attempt = n => ({
  choice: "logical", attempts: 1, pass: true,
  output: `Fern: ${n} (expected ${n}) · Moss: 1 (expected 1)`,
});
const receipt = (ci, source = mossSource) => new Blob([JSON.stringify({
  academy: "linkarooie-v1", mode: "browser practice", source, checkpoints: {ci},
})]);

test("only a matching practice result and new case count for the workshop", async () => {
  const ci = { practice: attempt(2), transfer: attempt(3) };
  assert.equal(await checkMossReceipt(receipt(ci)), "complete");
  assert.equal(await checkMossReceipt(receipt({ practice: ci.practice })), "transfer");
  assert.equal(await checkMossReceipt(receipt({ ...ci, transfer: attempt(2) })), "transfer");
  assert.equal(await checkMossReceipt(receipt({ ...ci, practice: { ...ci.practice, choice: "global" } })), "retry");
  assert.equal(await checkMossReceipt(receipt({ ...ci, practice: { ...ci.practice, attempts: 0 } })), "retry");
  assert.equal(await checkMossReceipt(receipt(ci, "other")), "invalid");
  assert.equal(await checkMossReceipt(receipt({})), "invalid");
  assert.equal(await checkMossReceipt(new Blob(["{"])), "invalid");
  assert.equal(await checkMossReceipt(new Blob([" ".repeat(128*1024), receipt(ci)])), "invalid");
});

test("a visit needs an ordered series and repeated clicks count once", () => {
  const tally = localReplayCounts();
  tally.request(); tally.start(); tally.complete(); tally.provider();
  assert.deepEqual(tally.totals(), { arrivals: 0, requests: 0, starts: 0, correct: 0, referrals: 0 });
  tally.arrive(); tally.request(); tally.request(); tally.start();
  tally.provider(); tally.complete(); tally.complete(); tally.provider(); tally.provider();
  tally.arrive(); tally.complete(); tally.provider(); tally.request();
  assert.deepEqual(tally.totals(), { arrivals: 2, requests: 2, starts: 1, correct: 1, referrals: 1 });
});

test("shared exercises follow progress and leave imported notes behind", async () => {
  const practice = { ...attempt(2), note: "PRIVATE" };
  const text = mossHandoff(await checkMossReceipt(receipt({ practice })));
  assert.match(text, /Add event C/);
  assert.doesNotMatch(text, /PRIVATE/);
  assert.equal(mossHandoff("invalid"), "");
  assert.match(mossHandoff("retry"), /one hint/);
  assert.match(mossHandoff("complete"), /C twice to Moss/);
});
