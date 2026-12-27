import test from 'node:test';
import assert from 'node:assert/strict';
import { findWheels } from '../src/lib/spin-presets.mjs';
import { spinOrigin, spinDomainRequest } from '../src/lib/spin-site.mjs';
import { sparkStop, sparkPosition } from '../src/browser/spin-spark.mjs';

test('public sitemap enumerates only distinct default public wheels, homepage and slots', async () => {
  const res = spinDomainRequest(new Request(spinOrigin + '/sitemap.xml'));
  const urls = [...(await res.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  const expected = ['', '?display=slots', ...findWheels().map((w) => '?preset=' + w.id)];
  assert.deepEqual(urls.sort(), expected.map((path) => spinOrigin + '/' + path).sort());
  assert.equal(new Set(urls).size, urls.length);
});
test('category, intersecting tags and free text find useful wheels', () => {
  assert.deepEqual(
    findWheels('#travel #food').map((p) => p.id),
    ['trip-food'],
  );
  assert.equal(findWheels('summer beer')[0].id, 'summer-beer');
  assert.equal(findWheels('#travel monuments')[0].id, 'trip-landmarks');
  assert.equal(findWheels('random country')[0].id, 'trip-countries');
});
test('Triple spark awards the closest visible symbol, including at rollover', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 3.9].map((v) => sparkStop(v).points),
    [100, 25, 0, 25, 100],
  );
  for (let i = 0; i < 3; i++) {
    assert.equal(sparkPosition(i, 700, true), i + 1);
    assert.equal(sparkStop(sparkPosition(i, (3 - i) * 750, true)).points, 100);
  }
});
