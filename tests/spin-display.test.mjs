import test from 'node:test';
import assert from 'node:assert/strict';
import { boardDraw } from '../src/lib/artwork-board.ts';
import { displayUrl, reelPosition, reelStops, wrapReel } from '../src/lib/spin-display.mjs';

test('switching display is reversible for active sessions and replays', () => {
  for (const key of ['session=abc', 'example=coin']) {
    const original = 'https://spin.loftwah.com/?' + key + '&round=2#score';
    const slots = displayUrl(original, true);
    assert.equal(displayUrl(slots, true), slots);
    assert.equal(displayUrl(slots, false), original);
  }
});

test('artwork retains identity, order and draw config across displays', () => {
  const pieces = [
    { id: 'b', title: 'Same & same' },
    { id: 'a', title: 'Same & same' },
  ];
  const wheel = new URL(boardDraw(pieces));
  const slots = new URL(boardDraw(pieces, true));
  assert.equal(slots.searchParams.get('board'), 'b,a');
  assert.equal(slots.searchParams.get('display'), 'slots');
  assert.equal(wheel.hash, slots.hash);
  const config = JSON.parse(new URLSearchParams(slots.hash.slice(1)).get('wheel'));
  assert.deepEqual(config.entries, ['1. Same & same', '2. Same & same']);
});

test('reels settle independently on the recorded choice for every draw size', () => {
  assert.ok(reelStops[0] < reelStops[1] && reelStops[1] < reelStops[2]);
  assert.equal(reelStops[2], 1);
  for (let size = 2; size <= 160; size++) {
    for (let target = 0; target < size; target++) {
      for (const from of [-1, 0, size - 1]) {
        reelStops.forEach((stop, i) => {
          assert.equal(reelPosition(i, size, from, target, 0), from < 0 ? i % size : from);
          for (const boost of [0, 5]) {
            const before = reelPosition(i, size, from, target, stop * 0.99, boost);
            assert.equal(wrapReel(Math.round(before), size), target);
            assert.equal(reelPosition(i, size, from, target, stop, boost), target);
            assert.equal(reelPosition(i, size, from, target, 1, boost), target);
          }
        });
      }
    }
  }
});
