import assert from 'node:assert/strict';
import test from 'node:test';
import { isolationReport, withoutCodexPromptEcho } from '../src/lib/fresh-agent.ts';

const marker = 'scripts/roles.mjs';
const prompt = `Use the supplied role pack.\nnode ${marker} check\nnode ${marker} brief\n`;
const header = 'OpenAI Codex\nsession id: 00000000-0000-4000-8000-000000000001\n--------\nuser\n';

test('Codex startup diagnostics can separate the exact input echo from the reply', () => {
  const diagnostics = 'diagnostic line\ncodex\nDone.\n';
  const stderr = header + prompt + diagnostics;
  assert.equal(withoutCodexPromptEcho(stderr, prompt), header + '[provided prompt]\n' + diagnostics);
});

test('assistant or tool output quoting the role pack still counts toward contamination', () => {
  const stderr = header + prompt + 'diagnostic line\ncodex\n' + prompt + 'exec\n' + marker;
  const report = isolationReport(withoutCodexPromptEcho(stderr, prompt), [marker]);
  assert.deepEqual(report.hits, { [marker]: 3 });
});

test('an altered, truncated or later apparent input echo remains evidence', () => {
  for (const stderr of [
    header + prompt.replace('role pack', 'pack'),
    header + prompt.slice(0, -4),
    'codex\nHere is a recorded session:\n' + header + prompt,
    'user\n' + prompt,
  ]) {
    assert.equal(withoutCodexPromptEcho(stderr, prompt), stderr);
  }
});
