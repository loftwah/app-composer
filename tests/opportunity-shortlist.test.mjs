import assert from 'node:assert/strict';
import test from 'node:test';
import { createOpportunityShortlist } from '../src/lib/opportunity-shortlist.mjs';
import { opportunityCalendarDates, opportunityDate, opportunityDateTime, opportunityFeedScope, opportunityNextDate, opportunities, opportunityShortDate } from '../src/lib/opportunities.ts';

const legacyKey = 'composer-opportunities-shortlist-v1';
const ids = ['a', 'b'];
const choices = ids.flatMap(id => [false, true].map(selected => ({ id, selected })));

function storage(legacy) {
  const entries = new Map([[legacyKey, legacy]]);
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
}

test('stale tabs converge to the last explicit choice for each listing', () => {
  // Enumerate all depth-four schedules across both tabs, items and intents,
  // with no reads until after all writes.
  const actions = [0, 1].flatMap(tab => choices.map(choice => ({ tab, ...choice })));
  for (const a of actions) for (const b of actions) for (const c of actions) for (const d of actions) {
    const disk = storage('["a"]');
    const tabs = [0, 1].map(() => createOpportunityShortlist(() => disk));
    for (const tab of tabs) tab.read(ids);
    const expected = new Set(['a']);
    for (const { tab, id, selected } of [a, b, c, d]) {
      tabs[tab].set(id, selected);
      if (selected) expected.add(id);
      else expected.delete(id);
    }
    for (const tab of [...tabs, createOpportunityShortlist(() => disk)]) {
      assert.deepEqual(tab.read(ids), { saved: expected, temporary: false });
    }
  }
});

test('junk legacy data and denied writes leave the shortlist usable', () => {
  for (const legacy of ['{broken', 'null', '42', '{}', '[false, {"a": 1}]']) {
    const disk = storage(legacy);
    const tab = createOpportunityShortlist(() => disk);
    assert.deepEqual(tab.read(ids).saved, new Set());
    tab.set('a', true);
    assert.deepEqual(tab.read(ids).saved, new Set(['a']));
    assert.equal(disk.getItem(legacyKey), legacy);
  }

  const disk = storage('["a"]');
  const write = disk.setItem;
  const tab = createOpportunityShortlist(() => disk);
  tab.read(ids);
  disk.setItem = () => { throw new Error('Quota exceeded'); };
  assert.deepEqual(tab.set('a', false), { saved: new Set(), temporary: true });
  assert.deepEqual(tab.read(ids), { saved: new Set(), temporary: true });
  disk.setItem = write;
  assert.deepEqual(tab.set('b', true), { saved: new Set(['b']), temporary: true });
  assert.deepEqual(tab.set('a', true), { saved: new Set(['a', 'b']), temporary: false });

  const blocked = createOpportunityShortlist(() => { throw new Error('Storage blocked'); });
  assert.deepEqual(blocked.read(ids), { saved: new Set(), temporary: true });
  blocked.set('b', true);
  assert.deepEqual(blocked.read(ids), { saved: new Set(['b']), temporary: true });
});

test('calendar actions stay in the future and the next shortcut selects the earliest action', () => {
  for (const record of opportunities()) {
    const dates = [record.startsAt, record.endsAt, record.closesAt].filter(Boolean).map(Date.parse);
    for (const now of [0, ...dates.flatMap(date => [date - 1, date, date + 1])]) {
      const available = opportunityCalendarDates(record, now);
      assert.ok(available.every(({ date }) => Date.parse(date) > now));
      const earliest = Math.min(...available.map(({ date }) => Date.parse(date)));
      assert.equal(Date.parse(opportunityNextDate(record, now)?.date) || Infinity, earliest);
    }
  }
});

test('subscription URLs exclude one-off filters and inherit only their valid region and category', () => {
  for (const region of ['', 'melbourne', 'bad', '__proto__']) {
    for (const category of ['', 'funding', 'bad', 'constructor']) {
      const input = new URLSearchParams({ region, category, q: 'AI', show: 'all', sort: 'date' });
      assert.deepEqual([...opportunityFeedScope(input)], [
        ...(region === 'melbourne' ? [['region', region]] : []),
        ...(category === 'funding' ? [['category', category]] : []),
      ]);
    }
  }
});

test('reused date formatters retain the output across daylight-saving boundaries', () => {
  const melbourne = 'Australia/Melbourne';
  const formats = [
    [opportunityDate, { dateStyle: 'medium', timeZone: 'UTC' }],
    [opportunityShortDate, { day: 'numeric', month: 'short', year: 'numeric', timeZone: melbourne }],
    [opportunityDateTime, { dateStyle: 'full', timeStyle: 'short', timeZone: melbourne }],
  ];
  for (const [format, options] of formats) {
    for (const day of ['2026-01-01', '2026-04-04', '2026-10-03', '2026-12-31']) {
      for (const hour of [0, 12, 13, 14, 15, 16, 23]) {
        const date = new Date(Date.parse(day) + hour * 3_600_000);
        assert.equal(format(date.toISOString()), new Intl.DateTimeFormat('en-AU', options).format(date));
      }
    }
  }
});

test('a closed program stays in the funding archive once and leaves current listings', async () => {
  const { filterOpportunities } = await import('../src/lib/opportunities.ts');
  const now = Date.parse('2026-12-20T05:00:00Z');
  const find = query => filterOpportunities(new URLSearchParams(query), now).matches
    .filter(item => item.id === 'industry-growth-program');
  assert.equal(find('category=funding').length, 0);
  const archive = find('category=funding&show=all');
  assert.equal(archive.length, 1);
  assert.equal(archive[0].status, 'closed');
  assert.deepEqual(opportunityCalendarDates(archive[0], now), []);
});

test('calendar downloads stop at the Melbourne recheck boundary and stay off after withdrawal', () => {
  const listing = {
    ...opportunities()[0], status: 'open', verifiedOn: '2026-12-20',
    closesAt: '2027-01-26T01:00:00Z', startsAt: '2027-02-01T01:00:00Z',
    endsAt: '2027-02-01T02:00:00Z', lastDay: undefined,
  };
  const midnight = Date.parse('2027-01-20T00:00:00+11:00');
  assert.deepEqual(opportunityCalendarDates(listing, midnight - 1).map(slot => slot.kind), ['deadline', 'event']);
  assert.deepEqual(opportunityCalendarDates(listing, midnight), []);
  assert.equal(opportunityNextDate(listing, midnight), null);
  const renewed = { ...listing, verifiedOn: '2027-01-20' };
  assert.equal(opportunityNextDate(renewed, midnight).date, listing.closesAt);
  assert.deepEqual(opportunityCalendarDates({ ...renewed, status: 'withdrawn' }, midnight), []);
});
