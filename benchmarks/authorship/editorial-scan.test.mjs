import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepareEditorialScan, summarizeEditorialScan } from './editorial-scan.mjs';

test('plans exact eligible prose, excludes short text, and cannot disclose either in the plan', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'editorial-scan-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const manifest = join(directory, 'manifest.json');
  const prose = 'Check the proposed change with the actual test. '.repeat(10).trim();
  await writeFile(join(directory, 'article.txt'), prose + '\n');
  await writeFile(join(directory, 'title.txt'), 'Too short');
  await writeFile(manifest, JSON.stringify({ revision: 'example',
    samples: [{ id: 'test', file: 'article.txt' }, { id: 'title', file: 'title.txt' }],
  }));

  const before = await prepareEditorialScan(manifest, 5, 20);
  assert.equal(before.plan.model, 'pangram-4.1');
  assert.equal(before.plan.estimatedCents, 5);
  assert.equal(before.plan.excluded[0].words, 2);
  assert.equal(before.records[0].text, prose);
  assert.doesNotMatch(JSON.stringify(before.plan), /Too short|proposed change/);
  await writeFile(join(directory, 'article.txt'), prose + ' Now record the result.');
  const after = await prepareEditorialScan(manifest, 5, 20);
  assert.notEqual(before.plan.corpusSha256, after.plan.corpusSha256);
});

test('counts the AI-assisted fraction toward the target independently of the native label', () => {
  const plan = { reviewTargetPercent: 20, documents: [
    { id: 'over', hash: 'a', budgetWords: 100 },
    { id: 'under', hash: 'b', budgetWords: 100 },
    { id: 'pending', hash: 'c', budgetWords: 100 },
  ] };
  const data = summarizeEditorialScan(plan, [
    { id: 'over', event: 'terminal', stage: 'STAGE_SUCCESS', prediction_short: 'Mixed',
      fraction_ai: 0.15, fraction_ai_assisted: 0.10, fraction_human: 0.75 },
    { id: 'under', event: 'terminal', stage: 'STAGE_SUCCESS', prediction_short: 'Mixed',
      fraction_ai: 0.10, fraction_ai_assisted: 0.10, fraction_human: 0.80 },
    { event: 'billing', balanceDeltaCents: 10 },
  ]);
  assert.deepEqual(data.results.map(({ withinTarget, nativeHuman, status }) => [withinTarget, nativeHuman, status]), [
    [false, false, undefined], [true, false, undefined], [undefined, undefined, 'pending'],
  ]);
  assert.equal(data.balanceDeltaCents, 10);
});
