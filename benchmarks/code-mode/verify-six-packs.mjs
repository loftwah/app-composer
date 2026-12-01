import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hash } from '../agent-search/web.mjs';
import { expected, prompt } from './six-packs.mjs';

const receipt = JSON.parse(await readFile(process.argv[2] ?? new URL('six-pack-pilot.json', import.meta.url)));
const corpus = new URL('../../public/roles/v1/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', corpus)));
const source = [];
for (const id of manifest.packs.map(pack => pack.id).sort()) {
  const markdown = await readFile(new URL(id + '.md', corpus), 'utf8');
  const section = markdown.split(/^## Output\s*$/m)[1].split(/^## /m)[0];
  const labels = [...section.matchAll(/^- \*\*([^\n]*?):\*\*/gm)].map(match => match[1]);
  assert.ok(labels.length >= 2);
  source.push({ id, first: labels[0], last: labels.at(-1) });
}
assert.deepEqual(source, expected);
assert.deepEqual(source, receipt.expected);
assert.equal(receipt.prompt, prompt);
assert.equal(receipt.promptSha256, hash(prompt));
assert.equal(receipt.maxRequests, 7);
assert.equal(receipt.timeoutMs, 120_000);
assert.deepEqual(receipt.trials.map(trial => trial.mode), ['direct', 'native', 'native', 'direct']);

const bodySizes = new Map();
for (const name of ['manifest.json', ...source.map(row => row.id + '.md')]) {
  const bytes = await readFile(new URL(name, corpus));
  const path = '/roles/v1/' + name;
  assert.equal(receipt.corpus[path], hash(bytes));
  bodySizes.set(path, bytes.length);
}

const rows = [];
for (const trial of receipt.trials) {
  const paths = trial.requests.map(r => r.path);
  const validReads = paths[0] === '/roles/v1/manifest.json' && new Set(paths).size === 7 && paths.length === 7 &&
    trial.requests.every(r => bodySizes.has(r.path) && bodySizes.get(r.path) === r.bytes && r.status === 200 && r.sha256 === receipt.corpus[r.path]);
  assert.equal(trial.checks.verifiedReadPaths, validReads);
  const outer = trial.mode === 'native' ? 'execute' : 'publicsite_read_page';
  assert.equal(trial.checks.verifiedOuterMode, trial.tools.length > 0 && trial.tools.every(t => t.name === outer));
  const answer = JSON.parse(trial.answer);
  assert.equal(trial.checks.bareJson, Array.isArray(answer));
  assert.deepEqual(answer.map(row => row.id), source.map(row => row.id));
  for (const row of answer) assert.deepEqual(Object.keys(row).sort(), ['first', 'id', 'last']);
  const correctLabels = source.reduce((n, row, i) => n + Number(row.first === answer[i].first) + Number(row.last === answer[i].last), 0);
  assert.equal(trial.checks.fieldsMatch, correctLabels === 12);
  assert.ok(trial.tools.every(t => Number.isSafeInteger(t.outputUtf8Bytes) && t.outputUtf8Bytes >= 0 && /^[0-9a-f]{64}$/.test(t.outputSha256)));
  rows.push({
    trial: trial.id, elapsedMs: trial.elapsedMs, steps: trial.steps.length, outer: trial.tools.length, reads: paths.length,
    bodyBytes: trial.requests.reduce((n, r) => n + r.bytes, 0), returnedBytes: trial.tools.reduce((n, t) => n + t.outputUtf8Bytes, 0),
    uncachedInput: trial.steps.reduce((n, step) => n + step.tokens.input, 0), cachedRead: trial.steps.reduce((n, step) => n + step.tokens.cache.read, 0),
    correctLabels,
  });
}
console.table(rows);
