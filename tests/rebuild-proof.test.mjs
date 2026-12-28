import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseLocalBenchmarkResult } from '../src/lib/benchmark-local-result.ts';
import { initialLaunchpad, launchpadSpec, specToLaunchpad } from '../src/lib/launchpad.mjs';
import { findBenchmarkCheck } from '../src/lib/benchmark-suite.mjs';

const text = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const json = file => JSON.parse(text(file));
const recorded = json('benchmarks/results/flow-01/result.json');
const blueprint = json('benchmarks/results/flow-01/ring-market.json');
const card = text('src/components/RebuildProof.astro');

test('the editor card uses a pinned pack run rather than the historical reference or a deployment', () => {
  const result = parseLocalBenchmarkResult(recorded);
  assert.equal(result.source, '02215c74b3da93125ce24b1e1078f956c0a9c9bb');
  assert.notEqual(result.source, recorded.pack.evidence.source);
  assert.equal(result.generatedAt, '2026-12-26T04:38:33.899Z');
  assert.deepEqual(result.totals, recorded.totals);
  assert.equal(result.packId, 'FLOW-01');
  const spec = json('benchmarks/suites/flow-01.json');
  assert.equal(result.totals.pass, spec.checks.length);
  for (const check of spec.checks) {
    assert.equal(findBenchmarkCheck(recorded, check, spec.id)?.status, 'pass');
  }
  assert.match(card, /parseLocalBenchmarkResult\(result\)/);
  assert.match(card, /git switch --detach \$\{result.source\}/);
  assert.match(card, /did not deploy Composer/);
});

test('Ring market can be imported and exported in the demo without carrying a deployment grant', () => {
  const digest = createHash('sha256').update(JSON.stringify(blueprint, null, 2) + '\n').digest('hex');
  assert.ok(card.includes(digest));
  assert.equal(blueprint.deployment.mode, 'preview');
  assert.equal(blueprint.deployment.approval, 'verification-required');
  const imported = specToLaunchpad(blueprint, initialLaunchpad());
  assert.equal(imported.state.project.name, 'Ring market');
  assert.equal(imported.state.links.length, 3);
  assert.ok(imported.notCarried.some(line => line.includes('current app versions')));
  const unknown = structuredClone(blueprint);
  unknown.sources[0].commit = '0'.repeat(40);
  assert.throws(() => specToLaunchpad(unknown, initialLaunchpad()));
  const { spec } = launchpadSpec(imported.state);
  // New releases may advance the app pins. The dated download keeps the originals.
  for (const field of ['config', 'cards', 'apps', 'privacy', 'appSettings', 'deployment']) {
    assert.deepEqual(spec[field], blueprint[field]);
  }
});

test('the demo, product and developer routes point to the same challenge', () => {
  for (const path of ['PRODUCT.md', 'README.md', 'src/pages/guide.astro', 'src/pages/architecture.astro', 'src/pages/demo.astro']) {
    assert.match(text(path), /\/benchmarks\/suites#self-rebuild/, path);
  }
  const page = text('src/pages/benchmarks/suites.astro');
  assert.match(page, /id="self-rebuild"/);
  assert.match(page, /selfRebuild\.evidenceRecorded\.length/);
  assert.match(page, /<RebuildProof \/>/);
  assert.match(card, /href="\/benchmarks\/suites#flow-proof"/);
});
