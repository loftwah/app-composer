import test from 'node:test';
import assert from 'node:assert/strict';
import { opportunities } from '../src/lib/opportunities.ts';
import { GET as data } from '../src/pages/opportunities/data.json.ts';
import { GET as rss } from '../src/pages/opportunities/feed.xml.ts';

test('a correction replaces the previous notice, withdrawal retires the action', async t => {
  t.mock.timers.enable({apis:['Date'], now:Date.parse('2026-12-27T04:00:00Z')});
  const entries = opportunities();
  const corrected = entries.find(item=>item.id==='acmd-pitch-2027');
  const record = {...corrected, id:'publication-fixture', change:undefined};
  entries.push(record);
  t.after(()=>entries.splice(entries.indexOf(record),1));
  const url = new URL('https://example.test/?changes=1&show=all&region=melbourne&category=funding');
  const read = async () => {
    const {items} = await data({url}).json();
    const xml = await rss({url}).text();
    const found = items.filter(item=>item.id===record.id);
    const fragments = xml.split('<item>').filter(part=>part.includes('/publication-fixture<'));
    assert.equal(fragments.length,found.length);
    assert.ok(found.length<=1);
    return {item:found[0], feed:fragments[0]};
  };
  assert.equal((await read()).item,undefined);
  record.change=corrected.change;
  const first = await read();
  assert.match(first.feed,/8 February/);
  assert.equal(first.item.action,corrected.action);
  record.status='withdrawn';
  record.change='The organiser withdrew this listing.';
  const last = await read();
  assert.equal(last.item.action,null);
  assert.equal(last.item.proof,null);
  assert.match(last.feed,/Withdrawn/);
  assert.equal(last.feed.match(/<guid>.*?<\/guid>/)[0],first.feed.match(/<guid>.*?<\/guid>/)[0]);
  assert.ok(!last.feed.includes(corrected.change));
  record.status='open';
  record.verifiedOn='2026-11-01';
  assert.equal((await read()).item.action,null);
});

test('subscriptions never guess a region, category or digest when a link is malformed', async () => {
  for (const query of ['region=typo', 'category=unknown', 'region=constructor', 'category=',
    'region=melbourne&region=victoria', 'category=funding&category=funding',
    'changes=0&changes=1', 'changes=maybe']) {
    const url = new URL('https://example.test/?q=private-fixture&' + query);
    for (const read of [rss, data]) {
      const response = read({url});
      assert.equal(response.status, 400, query);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.doesNotMatch(await response.text(), /private-fixture|<item>|"items"/);
    }
  }
  const url = new URL('https://example.test/?region=melbourne&category=funding&changes=1&show=all');
  const xml = await rss({url}).text();
  const {items} = await data({url}).json();
  assert.deepEqual(items.map(row => row.id), ['acmd-pitch-2027']);
  assert.match(xml, /acmd-pitch-2027/);
  assert.equal(xml.split('<item>').length, 2);
});
