import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  splitTeams,
  readNames,
  remaining,
  withoutPreviousPicks,
  restoreOrder,
  drawOrder,
  orderText,
} from '../src/lib/spin-order.mjs';

const start = { entries: ['Blue', 'Red', 'Gold'], limit: 3, picks: [] };

test('paste accepts a full roster and rejects ambiguous or invalid names', () => {
  assert.deepEqual(readNames('  Blue \r\n\nRed\nGold   ').entries, start.entries);
  for (const text of [' A ', 'Café\nCAFE\u0301', 'Red\n\u202eBlue', 'A\n' + 'b'.repeat(57)])
    assert.ok(readNames(text).error);
  const roster = Array.from({ length: 160 }, (_, i) => String(i)).join('\n');
  assert.equal(readNames(roster).entries.length, 160);
  assert.ok(readNames(roster + '\nextra').error);
});
test('each draw consumes one unique entry, including when a random word is rejected', () => {
  const words = [4294967295, 2, 0];
  const first = drawOrder(start, 1, () => words.shift());
  assert.deepEqual(first.picks, [2]);
  assert.deepEqual(remaining(first), [0, 1]);
  const final = drawOrder(first, 10, () => words.shift());
  assert.equal(orderText(final), '1. Gold\n2. Blue\n3. Red');
  assert.deepEqual(first.picks, [2]);
  assert.deepEqual(drawOrder(final), final);
});
test('tab restore enforces a unique shortlist of valid indices', () => {
  const result = drawOrder({ ...start, limit: 2 }, 3);
  assert.deepEqual(restoreOrder(JSON.parse(JSON.stringify(result))), result);
  assert.equal(remaining(result).length, 1);
  for (const data of [
    { limit: 4 },
    { limit: 0 },
    { picks: [-1] },
    { picks: [2, 2] },
    { picks: [3] },
    { picks: ['1'] },
    { entries: ['a', 'A'] },
  ])
    assert.equal(restoreOrder({ ...start, ...data }), null);
});
test('all team sizes stay balanced throughout partial and full draws', () => {
  for (const n of [2, 3, 5, 8, 159, 160]) {
    const entries = Array.from({ length: n }, (_, i) => String(i));
    for (const count of [2, Math.max(2, Math.floor(n / 2)), n]) {
      const teams = entries.slice(0, count);
      for (const k of [0, 1, n - 1, n]) {
        const result = drawOrder({ entries, teams, limit: n, picks: [] }, k);
        assert.deepEqual(restoreOrder(result), result);
        const groups = splitTeams(result);
        const sizes = groups.map((g) => g.members.length);
        assert(Math.max(...sizes) - Math.min(...sizes) <= 1);
        assert.equal(new Set(groups.flatMap((g) => g.members)).size, k);
      }
    }
  }
});
test('invalid saved team labels or partial team limits cannot be resumed', () => {
  for (const teams of [[], ['A'], ['A', 'a'], ['A', 'B', 'C', 'D'], null, 42])
    assert.equal(restoreOrder({ ...start, teams }), null);
  assert.equal(restoreOrder({ ...start, teams: ['A', 'B'], limit: 2 }), null);
});

test('previous picks follow names through edits but never apply to a team allocation', () => {
  const previous = { entries: ['Café', 'Tea', 'Rail'], picks: [2, 0], limit: 2 };
  const choices = ['rail', 'Train', 'CAFE\u0301', 'Tea', 'Railway'];
  assert.deepEqual(withoutPreviousPicks(choices, previous), ['Train', 'Tea', 'Railway']);
  assert.deepEqual(withoutPreviousPicks(choices, { ...previous, teams: ['A', 'B'], limit: 3 }), choices);
  assert.deepEqual(withoutPreviousPicks(choices, null), choices);
  assert.equal(choices.length, 5);
  assert.deepEqual(previous.picks, [2, 0]);
});

test('restored picks stay independent and never admit a missing index', () => {
  const saved = { ...start, picks: [0] };
  const restored = restoreOrder(saved);
  saved.picks.push(0);
  assert.deepEqual(restored.picks, [0]);
  assert.equal(restoreOrder({ ...start, picks: Array(1) }), null);
  assert.equal(restoreOrder({ ...start, limit: '3' }), null);
});

test('a missing name or team cannot win a draw', () => {
  const entries = ['Wattle', 'Gum', 'Bottlebrush'];
  const state = {entries, limit: 3, picks: [1]};
  const incomplete = entries.slice();
  delete incomplete[1];
  assert.equal(restoreOrder({...state, entries: incomplete}), null);
  assert.equal(restoreOrder({...state, teams: incomplete}), null);
  assert.deepEqual(restoreOrder(state), state);
});
