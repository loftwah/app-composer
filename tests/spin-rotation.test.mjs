import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dialIndices, dialTitle } from '../src/browser/spin-wheel.mjs';
import { findWheels, spinPresetGroups } from '../src/lib/spin-presets.mjs';
import { rotations } from '../src/lib/spin-rotation.mjs';
import { spinChoiceLimit } from '../src/lib/spin-protocol.mjs';
import { packArtwork } from '../src/lib/spin-dining.mjs';

test('every result has a visible dial label without duplicating slices', () => {
  for (let n = 2; n <= spinChoiceLimit; n++) {
    for (let winner = 0; winner < n; winner++) {
      const names = dialIndices(n, winner);
      assert.equal(names[0], winner);
      assert.equal(new Set(names).size, n <= 16 ? n : 12);
      assert.ok(names.every((i) => i >= 0 && i < n));
    }
  }
});
test('each rotation has a matching Share record and a complete poster', () => {
  const cards = JSON.parse(readFileSync('src/lib/spin-share-20261127.json'));
  assert.equal(new Set(spinPresetGroups.map((g) => g.id)).size, spinPresetGroups.length);
  for (const [group, , rows] of rotations)
    for (const [id, title, , entries] of rows) {
      const card = cards.find((c) => c.id === 'composer-spin-rotation-' + id);
      assert.equal(new URL(card.projectUrl).searchParams.get('preset'), id);
      assert.equal(card.tags[2], group);
      assert.equal(new URL(card.previewUrl).pathname, packArtwork(id));
      assert.equal(
        card.original.sha256,
        createHash('sha256')
          .update(readFileSync('public' + packArtwork(id)))
          .digest('hex'),
      );
      assert.equal(findWheels(title)[0].id, id);
      assert.equal(findWheels(title)[0].entries.length, entries.length);
    }
});
test('searching for a specific choice finds the intended theme', () => {
  for (const [term, id] of Object.entries({
    Spaz4: 'quakeworld',
    'What should I read?': 'bookshelf',
    'KRS-One': 'rap-rotation',
    'Clerks II': 'cult-comedy',
    'Gucci Morty': 'sketchbook',
    ThePrimeagen: 'channel-surf',
  }))
    assert.ok(
      findWheels(term).some((w) => w.id === id),
      term,
    );
});

test('compact song titles retain credits when two recordings share a name', () => {
  const track = 'Everlong · Foo Fighters';
  assert.equal(dialTitle(track, [track, 'Blackbird']), 'Everlong');
  assert.equal(dialTitle(track, [track, 'Everlong · Live']), track);
  assert.equal(dialTitle('Custom · Choice', ['Custom · Choice']), 'Custom · Choice');
});
