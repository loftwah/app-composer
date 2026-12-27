import test from 'node:test';
import assert from 'node:assert/strict';
import {opportunityResults, opportunityUpdates, opportunityStatus, staleOpportunity} from '../src/lib/opportunities.ts';

const now = Date.parse('2026-12-27T04:00Z');
const selection = 'region=melbourne&category=funding';
const params = s => new URLSearchParams(s);

test('the reader can look up exactly one public listing without fuzzy fallbacks', () => {
  const [item] = opportunityResults(params('id=acmd-pitch-2027&show=all'), now);
  assert.equal(item.id, 'acmd-pitch-2027');
  for(const id of ['', 'acmd', '../', 'unknown'])
    assert.deepEqual(opportunityResults(params('show=all&id=' + id), now), []);
});
test('the regional roundup and changes API agree, including after the deadline', () => {
  for(const time of [now,Date.parse('2027-02-09T04:00Z')]){
    const updates = opportunityUpdates(params(selection+'&q=unrelated'), time);
    assert.deepEqual(updates.map(i=>i.id),['acmd-pitch-2027']);
    assert.deepEqual(updates,opportunityResults(params(selection+'&show=all&changes=1'),time));
    assert.match(updates[0].change,/8 February/);
    if(time>now){
      assert.equal(opportunityStatus(updates[0],time),'closed');
      assert.equal(staleOpportunity(updates[0],time),true);
    }
  }
});
test('only explicit changes appear, once each, regardless of one-off searches', () => {
  const updates = opportunityUpdates(params('q=local'),now);
  assert.ok(updates.length>=2);
  assert.equal(new Set(updates.map(i=>i.id)).size,updates.length);
  assert.ok(updates.every(i=>i.change.trim()));
  assert.deepEqual(opportunityUpdates(params('category=meetup'),now),[]);
});
test('a withdrawal stays visible even after the old deadline', () => {
  const [listing] = opportunityResults(params('id=acmd-pitch-2027&show=all'),now);
  assert.equal(opportunityStatus({...listing,status:'withdrawn'}, Date.parse('2027-02-09T04:00Z')), 'withdrawn');
});
