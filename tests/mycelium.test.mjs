import test from 'node:test';
import assert from 'node:assert/strict';
import { story, workersCost } from '../src/lib/mycelium.mjs';
import { publicPageCanonical, publicPagePaths } from '../src/lib/public-pages.mjs';

test('Mycelium has a Maestro canonical and public discovery', () => {
  assert.ok(publicPagePaths.includes(story.path));
  assert.equal(publicPageCanonical(story.path).href, 'https://maestro.loftwah.com/articles/mycelium');
});
test('Workers Standard uses distinct monthly allowances for CPU and requests', () => {
  for (const [n, ms, amount] of [[1,2,5], [8,5,5.2], [10,3,5], [11,1,5.3], [50,10,26.4], [50,20,36.4]]) {
    const {base, requests, cpu} = workersCost(n, ms);
    assert.equal((base + requests + cpu).toFixed(2), amount.toFixed(2));
  }
});
