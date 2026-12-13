import test from 'node:test';
import assert from 'node:assert/strict';
import { exploreRows, findWheels } from '../src/lib/spin-presets.mjs';

test('all Explore shortcuts open a playable wheel and the shelves are the same size', () => {
  const ids = new Set(findWheels().map((wheel) => wheel.id));
  for (const row of exploreRows) {
    assert.equal(new Set(row.ids).size, exploreRows[0].ids.length);
    for (const id of row.ids) assert.ok(ids.has(id), id);
  }
});

test('search understands common decisions, suburbs and destinations', () => {
  for (const [query, id] of Object.entries({
    'flip a coin': 'coin',
    'I am bored': 'today',
    'What should I watch?': 'movie-night',
    'What should we eat?': 'dinner',
    eat: 'dinner',
    'something free': 'low-cost-day',
    'who goes first': 'first',
    'Sunbury desserts': 'eat-sunbury-desserts',
    'Fushimi Kyoto': 'trip-japan',
  }))
    assert.equal(findWheels(query)[0]?.id, id, query);
  assert.ok(!findWheels('eat').some((wheel) => wheel.id === 'death-note'));
  assert.deepEqual(findWheels('flip a coin', 'Travel'), []);
});
