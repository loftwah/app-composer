import assert from 'node:assert/strict';
import test from 'node:test';
import { compare } from './measure.mjs';

const row = {
  method: 'copy', scenario: 'stale', consent: true, outcome: 'complete',
  seconds: [[0, 10, 'work'], [20, 30, 'review'], [30, 33, 'interruption'], [33, 39, 'rework']],
  switches: 2, decisions: 1, approvals: 0, unresolved: 2, costMicroUSD: 0, retries: 1,
  wrongVersions: 1, recoverySeconds: 6,
};
const kit = { ...row, method: 'kit', seconds: [[0, 31, 'work']] };

test('synthetic unit inputs exclude unattended time and do not double count review', () => {
  for (const pair of [[row, kit], [kit, row]]) {
    const [result] = compare([pair]);
    assert.equal(result.arms.copy.active, 29);
    assert.equal(result.arms.copy.review, 10);
    assert.equal(result.kitMinusComparatorActiveSeconds, 2);
  }
});
test('missing, abandoned and failed runs stay visible without a saving', () => {
  assert.deepEqual(compare([]), []);
  for (const pair of [[row], [row, { ...kit, outcome: 'abandoned' }], [{ ...row, outcome: 'failed' }, kit]]) {
    const [result] = compare([pair]);
    assert.equal(result.kitMinusComparatorActiveSeconds, null);
    assert.equal(Object.keys(result.arms).length, pair.length);
  }
});
test('refuse mismatched scenarios, duplicates, missing consent, overlaps and unknown counts', () => {
  for (const patch of [{ scenario: 'clean' }, { method: 'copy' }, { consent: false }, { seconds: [[0, 2, 'review'], [1, 3, 'work']] }, { decisions: null }]) {
    assert.throws(() => compare([[row, { ...kit, ...patch }]]));
  }
});
