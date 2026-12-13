import test from 'node:test';
import assert from 'node:assert/strict';
import { emblems, initialMatch, nextMatch, matched, held } from '../src/lib/spin-match.mjs';
import { dining, diningMap } from '../src/lib/spin-dining.mjs';
import { spinPresetById } from '../src/lib/spin-presets.mjs';
import { spinChoiceIconUrl } from '../src/browser/spin-art.mjs';

function pull(state, n) {
  return nextMatch(state, () => {
    const v = n % 4;
    n = Math.floor(n / 4);
    return v;
  });
}
test('three independent stops, an automatic pair hold and a bounded puzzle after two pulls', () => {
  let triples = 0,
    pairs = 0;
  assert.equal(emblems.length, 4);
  for (let n = 0; n < 64; n++) {
    const first = pull(initialMatch(), n);
    if (matched(first)) {
      triples++;
      continue;
    }
    if (new Set(first.row).size === 2) {
      pairs++;
      assert.equal(first.row.filter((v) => v === first.hold).length, 2);
    }
    for (const hold of new Set(first.row)) {
      for (let m = 0; m < 16; m++) {
        let state = pull({ ...first, hold }, m);
        first.row.forEach((value, i) => {
          if (value === hold) assert.equal(state.row[i], hold);
        });
        for (let step = 0; step < 6 && !matched(state); step++) {
          const i = state.row.findIndex((_, i) => held(state, i));
          assert.equal(nextMatch(state, undefined, i), state);
          state = nextMatch(state, () => assert.fail('No random rerolls during nudges'));
        }
        assert.ok(matched(state));
        assert.equal(nextMatch(state), state);
      }
    }
  }
  assert.equal(triples, 4);
  assert.equal(pairs, 36);
});
test('food wheels use eight illustrated options and a state-specific map destination per area', () => {
  assert.ok(dining.length >= 26);
  for (const place of dining) {
    const entries = spinPresetById[place.id].entries;
    assert.equal(entries.length, 8);
    for (const name of entries) {
      assert.ok(spinChoiceIconUrl(name));
      const url = new URL(diningMap(place, name));
      assert.equal(url.searchParams.get('query'), [name, place.name, place.state, 'Australia'].join(', '));
    }
  }
});

test('local menus are playable, independently shareable and included in each area list', async () => {
  const { diningById, distanceKm } = await import('../src/lib/spin-dining.mjs');
  const { spinDefaultPreset, findWheels } = await import('../src/lib/spin-presets.mjs');
  const { validateSpinConfig } = await import('../src/lib/spin-protocol.mjs');
  const { isSpinBrand } = await import('../src/browser/spin-art.mjs');
  const starter = spinPresetById[spinDefaultPreset].entries;
  assert.equal(starter.length, 8);
  assert.deepEqual(starter, spinPresetById.takeaway.entries.filter(isSpinBrand));
  assert.ok(findWheels('3429 dessert').some((wheel) => wheel.id === 'eat-sunbury-desserts'));
  for (const place of dining) {
    const all = spinPresetById[place.id + '-all'].entries;
    assert.ok(all.length > 8);
    assert.ok(place.menus.length >= 4);
    for (const { id, entries } of place.menus) {
      assert.equal(diningById.get(id), place);
      assert.ok(validateSpinConfig({ ...spinPresetById[id], bestOf: 1 }), id);
      for (const name of entries) assert.ok(all.includes(name) && spinChoiceIconUrl(name), name);
    }
  }
  const point = { latitude: -32.33, longitude: 115.815 };
  assert.equal([...dining].sort((a, b) => distanceKm(point, a) - distanceKm(point, b))[0].name, 'Baldivis');
  for (const name of ['sunbury', 'torquay', 'essendon', 'baldivis', 'rockingham', 'kwinana']) {
    for (const meal of ['dine-in', 'takeaway', 'desserts', 'cafes'])
      assert.ok(diningById.has('eat-' + name + '-' + meal));
  }
});
