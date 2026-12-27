import {test} from "node:test";
import assert from "node:assert/strict";
import {aggregates,estimate} from "./store-study.mjs";

test("recovery cannot arrive before the threshold, even at low cost",()=>{
  const plan={price:5,refunds:0,tax:0,channel:.2,development:700,operations:50,fee:100,recoupAt:1000};
  assert.equal(estimate(plan).breakEvenUnits,200);
  assert.equal(estimate({...plan,recoupAt:null}).breakEvenUnits,213);
  assert.equal(estimate({...plan,development:0}).breakEvenUnits,38);
  assert.equal(estimate({...plan,price:0}).breakEvenUnits,null);
  assert.throws(()=>estimate({...plan,channel:1.1}));
});
test("private aggregates retain monthly net adjustments without counting traffic as money",()=>{
  const header="month,app,net_usd_cents";
  assert.equal(aggregates(header).records.length,0);
  const row="2026-06,123,-82";
  assert.deepEqual(aggregates([header,row].join("\n")).records,[{month:"2026-06",app:"123",netUsdCents:-82}]);
  assert.throws(()=>aggregates([header,row,row].join("\n")));
  assert.throws(()=>aggregates("month,user,email"));
});
test("normalised UTM rows reuse campaign tags and reject mixed or malformed records",()=>{
  const header="month,app,utm_source,utm_medium,utm_campaign,visits,tracked,purchases\n";
  const row="2026-06,123,sample,referral,trial,10,4,2";
  assert.equal(aggregates(header+row).records[0].url,
    "https://store.steampowered.com/app/123/?utm_source=sample&utm_medium=referral&utm_campaign=trial");
  for(const invalid of [row+",other",row.replace("10","2"),row.replace("sample","Someone"),
    row.replace("2026-06","2026-15"),row.replace("referral","private"),row.replace("10","")])
    assert.throws(()=>aggregates(header+invalid));
});
