import test from 'node:test';
import assert from 'node:assert/strict';
import { regionalWidget } from '../src/lib/opportunity-widget.ts';
import { filterOpportunities, regions, staleOpportunity } from '../src/lib/opportunities.ts';
import { widgetRecipeIndex } from '../src/lib/widget-recipe-index.ts';
import { GET } from '../src/pages/widgets/regional-opportunities-v1.json.ts';

const now = Date.parse('2026-12-27T04:00:00Z');

test('every listed region has a bounded script-free recipe using only checked public titles and canonical links', () => {
  const actions = widgetRecipeIndex.widgets.find(widget => widget.id === 'regional-opportunities').actions;
  assert.deepEqual(actions.map(action => action.label), Object.values(regions));
  for (const action of actions) {
    const params = new URL(action.url).searchParams;
    const data = regionalWidget(params.get('region'), now);
    assert.equal(data.label, action.label);
    assert.equal(new URL(data.directory).search, new URL(action.url).search);
    assert.equal(new URL(data.feed).search, new URL(action.url).search);
    assert.ok(data.entries.length <= 3);
    assert.doesNotMatch(data.html, /<(?:script|iframe|form|img)\b|apply now/i);
    const eligible = filterOpportunities(params, now).matches;
    for (const entry of data.entries) {
      assert.deepEqual(Object.keys(entry), ['title', 'verifiedOn', 'url']);
      const record = eligible.find(row => row.title === entry.title);
      assert.equal(record.verifiedOn, entry.verifiedOn);
      assert.equal(staleOpportunity(record, now), false);
      assert.ok(data.html.includes(entry.url) && data.html.includes(entry.verifiedOn));
    }
  }
});

test('unrecognised or ambiguous selections fail closed', async () => {
  for (const query of ['', 'region=constructor', 'region=nonsense', 'region=watch&region=melbourne']) {
    const response = await GET({url: new URL('https://example.com/?' + query)});
    assert.equal(response.status, 400);
  }
  const valid = await GET({url: new URL('https://example.com/?region=melbourne&q=private')});
  assert.equal(valid.status, 200);
  assert.equal(valid.headers.get('cache-control'), 'no-store');
  assert.doesNotMatch(await valid.text(), /private|example\.com/);
});

test('stale records drop out while the regional directory stays available', () => {
  const data = regionalWidget('melbourne', Date.parse('2100-01-01T00:00:00Z'));
  assert.deepEqual(data.entries, []);
  assert.ok(data.html.includes(data.directory));
  assert.match(data.html, /No recent checks/);
});
