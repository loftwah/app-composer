import test from 'node:test';
import assert from 'node:assert/strict';
import { trips, destinationLinks } from '../src/lib/spin-travel.mjs';
import { findWheels } from '../src/lib/spin-presets.mjs';
import { packLink, questionsFor, readPack, lookupPack } from '../src/lib/spin-pack-links.mjs';

test('Travel is searchable by city and landmark and routes to a specific stop', () => {
  assert.equal(findWheels('Fushimi Kyoto', 'Travel')[0].id, 'trip-japan');
  assert.equal(findWheels('', 'Travel').length, 18);
  for (const trip of trips) {
    assert.ok(trip.places.length >= 8);
    assert.equal(new Set(trip.places.map(place=>place.name)).size,trip.places.length);
    for (const { name, start, destination } of trip.places) {
      const links = destinationLinks(trip.id, name);
      assert.equal(links.start, start);
      assert.equal(new URL(links.map).searchParams.get('query'), destination);
      const directions = new URL(links.directions);
      assert.equal(directions.searchParams.get('destination'), destination);
      assert.equal(directions.searchParams.has('origin'), false);
    }
  }
  assert.equal(destinationLinks('takeaway', 'Tokyo'), null);
});
test('Choosing a new question keeps the edited lineup, display and series', () => {
  for (const id of ['chainsaw-man', 'trip-japan', 'eat-sunbury']) {
    for (const question of [...questionsFor(id), 'What about this one?']) {
      const config = { question, entries: [...lookupPack(id).entries.slice(1), 'A new pick'], bestOf: 5 };
      const url = new URL(packLink(config, id, true));
      assert.equal(url.searchParams.get('display'), 'slots');
      assert.deepEqual(readPack(url), config);
    }
  }
});
