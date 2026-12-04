import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { promptModule, readPromptDraft, renderPrompt } from '../src/lib/prompt-library.ts';

import { GET as getMaestroExample } from '../src/pages/downloads/release-promotion/maestro.json.ts';

const job = 'promote-release';
const script = new URL('../scripts/prepare-release-promotion.mjs', import.meta.url);

function prepare(input) {
  return spawnSync(process.execPath, [script.pathname], { input, encoding: 'utf8' });
}

test('the linked Maestro example restores and renders the same browser and CLI prompt body', async () => {
  const module = promptModule(job);
  const example = module.prerequisites.find(link => link.href.endsWith('.json'));
  assert.equal(promptModule(module.related).id, 'share-kit');
  assert.equal(example.href, '/downloads/release-promotion/maestro.json');
  const source = await getMaestroExample().text();
  const values = JSON.parse(source);
  const restored = readPromptDraft(JSON.stringify({ version: 1, modules: { [job]: values } }));
  assert.deepEqual(restored[job], values);
  const preview = renderPrompt(job, restored[job]);
  assert.deepEqual(preview.missing, []);
  const handoff = prepare(source);
  assert.equal(handoff.status, 0, handoff.stderr);
  assert.equal(handoff.stdout, preview.text);
  for (const value of Object.values(values)) assert.ok(preview.text.includes(value));
});

test('a release alone prepares a brief and missing proof is surfaced in both routes', () => {
  const missing = renderPrompt(job, {}).missing;
  assert.deepEqual(missing, ['release']);
  const minimal = { release: 'A pinned project release' };
  assert.equal(prepare(JSON.stringify(minimal)).stdout, renderPrompt(job, minimal).text);
  const failed = prepare('{}');
  assert.notEqual(failed.status, 0);
  assert.equal(failed.stdout, '');
  assert.ok(failed.stderr.includes(missing.join(', ')));
  for (const input of ['{"unexpected":"value"}', 'invalid json', 'null']) {
    const invalid = prepare(input);
    assert.notEqual(invalid.status, 0);
    assert.equal(invalid.stdout, '');
  }
});
