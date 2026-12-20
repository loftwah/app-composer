import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readNames, remaining, restoreOrder, drawOrder, orderText } from '../src/lib/spin-order.mjs';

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
