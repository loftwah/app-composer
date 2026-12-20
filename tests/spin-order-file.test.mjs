import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawOrder, remaining } from '../src/lib/spin-order.mjs';
import { orderFileLimit, readOrderFile, writeOrderFile } from '../src/lib/spin-order-file.mjs';

const state = {
  entries: ['Wattle', 'Gum', 'Bottlebrush', 'Banksia'],
  limit: 4,
  picks: [2, 1],
  teams: ['Sun', 'Moon'],
};
const file = (data) => new Blob([data]);

test('resume and roster preserve teams and limit without changing the source draw', async () => {
  const restored = await readOrderFile(file(await writeOrderFile(state)));
  assert.deepEqual(restored, state);
  const finished = drawOrder(restored, remaining(restored).length);
  assert.deepEqual(finished.picks.slice(0, 2), [2, 1]);
  assert.equal(new Set(finished.picks).size, 4);
  assert.deepEqual(await readOrderFile(file(await writeOrderFile(state, true))), { ...state, picks: [] });
  assert.deepEqual(state.picks, [2, 1]);
  for (const picks of [[], [0], [1, 0]]) {
    const short = { entries: state.entries, limit: 2, picks };
    assert.deepEqual(await readOrderFile(file(await writeOrderFile(short))), short);
  }
});
test('reject damaged, oversized, unknown, inconsistent and changed files', async () => {
  const snapshot = JSON.parse(await writeOrderFile(state));
  const changed = (draw) => JSON.stringify({ ...snapshot, draw: { ...state, ...draw } });
  for (const data of [
    'not json',
    'null',
    JSON.stringify({ ...snapshot, version: 'spin.draw/2' }),
    changed({ picks: [1, 1] }),
    changed({ picks: [1, 2] }),
    changed({ teams: ['East', 'West'] }),
    changed({ entries: state.entries.slice().reverse() }),
  ])
    await assert.rejects(readOrderFile(file(data)));
  await assert.rejects(
    readOrderFile({
      size: orderFileLimit + 1,
      text() {
        throw Error();
      },
    }),
    /128 KB/,
  );
});
test('maximum Unicode roster with 160 teams fits', async () => {
  const entries = Array.from({ length: 160 }, (_, i) => String(i) + '字'.repeat(53));
  const full = drawOrder({ entries, teams: entries, limit: 160, picks: [] }, 160);
  const exportFile = file(await writeOrderFile(full));
  assert(exportFile.size < orderFileLimit);
  assert.deepEqual(await readOrderFile(exportFile), full);
});
