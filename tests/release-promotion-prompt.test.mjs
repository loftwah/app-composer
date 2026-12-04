import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { promptModule, readPromptDraft, renderPrompt } from '../src/lib/prompt-library.ts';

const job = 'promote-release';
const script = new URL('../scripts/prepare-release-promotion.mjs', import.meta.url);

function prepare(input) {
  return spawnSync(process.execPath, [script.pathname], { input, encoding: 'utf8' });
}

test('the linked project briefs survive device draft restore and match the agent handoff byte for byte', () => {
  const module = promptModule(job);
  const examples = module.prerequisites.filter(link => link.href.endsWith('.json'));
  assert.equal(examples.length, 2);
  assert.equal(promptModule(module.related).id, 'share-kit');
  const handoffs = [];
  for (const example of examples) {
    const source = readFileSync(new URL('../public' + example.href, import.meta.url), 'utf8');
    const values = JSON.parse(source);
    const restored = readPromptDraft(JSON.stringify({ version: 1, modules: { [job]: values } }));
    assert.deepEqual(restored[job], values);
    const preview = renderPrompt(job, restored[job]);
    assert.deepEqual(preview.missing, []);
    const handoff = prepare(source);
    assert.equal(handoff.status, 0, handoff.stderr);
    assert.equal(handoff.stdout, preview.text);
    for (const value of Object.values(values)) assert.ok(preview.text.includes(value));
    assert.equal(prepare(source).stdout, handoff.stdout);
    handoffs.push(handoff.stdout);
  }
  assert.notEqual(handoffs[0], handoffs[1]);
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
