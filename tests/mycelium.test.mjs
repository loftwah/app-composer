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

test('the self-contained app has one static block of each kind registered with Astro CSP', async () => {
  const { readFile } = await import('node:fs/promises');
  const page = await readFile(new URL('../src/pages/articles/mycelium.astro', import.meta.url), 'utf8');
  const app = await readFile(new URL('../src/lib/lineup.html', import.meta.url), 'utf8');
  for (const tag of ['style','script']) {
    const [before, block, ...extra] = app.split('<' + tag + '>');
    assert.ok(before && block && !extra.length);
    assert.equal(block.split('</' + tag + '>').length, 2);
    assert.ok(page.includes("Astro.csp?.insert" + (tag === 'style' ? 'Style' : 'Script') + "Hash(blockHash('" + tag + "'))"));
  }
});
