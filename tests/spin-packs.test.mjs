import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { lookupPack, packLink, readPack } from '../src/lib/spin-pack-links.mjs';
import { findWheels, spinPresetById } from '../src/lib/spin-presets.mjs';
import { featured } from '../src/lib/spin-packs.mjs';
import { spinChoiceIconUrl } from '../src/browser/spin-art.mjs';

test('exact matches outrank crossover mentions and every pack has artwork and stable links', () => {
  assert.equal(findWheels('project sekai')[0].id, 'project-sekai');
  assert.equal(findWheels('chainsaw man')[0].id, 'chainsaw-man');
  assert.equal(findWheels().length, new Set(findWheels().map((w) => w.id)).size);
  for (const id of featured) assert.ok(lookupPack(id));
  for (const { id, entries, question } of findWheels()) {
    for (const ext of ['jpg', 'webp']) assert.ok(existsSync('public/spin-brand/packs/' + id + '.' + ext), id);
    for (const entry of entries)
      if (spinChoiceIconUrl(entry)) assert.ok(existsSync('public' + spinChoiceIconUrl(entry)), entry);
    for (const bestOf of [0, 1, 3, 21]) {
      const config = { question, entries, bestOf };
      const url = new URL(packLink(config, id, true));
      assert.equal(url.hash, '');
      assert.deepEqual(readPack(url), config);
    }
  }
});
test('large pack edits round trip with order, Unicode and the exact enabled lineup', () => {
  const id = 'chainsaw-man';
  const names = spinPresetById[id].entries;
  assert.equal(names.length, 152);
  const config = {
    question: 'Cosplay & sketch?',
    entries: [names[1], names[0], ...names.slice(3), '🔥 + ?'],
    bestOf: 5,
  };
  const url = new URL(packLink(config, id, true));
  assert.ok(url.href.length < 250);
  assert.equal(url.searchParams.get('preset'), id);
  assert.equal(url.searchParams.get('display'), 'slots');
  assert.deepEqual(readPack(url), config);
});
test('bad edits never silently change a lineup', () => {
  for (const e of [
    [[0, 152]],
    [[2, 1]],
    [
      [0, 151],
      [0, 151],
    ],
    [-1, 2],
    [0, 0],
    [0, null],
  ]) {
    assert.equal(
      readPack(
        new URL('https://spin.loftwah.com/?preset=chainsaw-man#mix=' + encodeURIComponent(JSON.stringify({ e }))),
      ),
      null,
    );
  }
  assert.equal(lookupPack('__proto__'), undefined);
});
