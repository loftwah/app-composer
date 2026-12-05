import test from 'node:test';
import assert from 'node:assert/strict';
import { grade, localGguf, validate } from './archive-replay.mjs';

const packet = () => ({
  schema: 'archive-replay/v1',
  model: 'local:test',
  evidence: [{
    id: 'earlier', group: 'older-task', source: 'local:1', availableAt: '2026-12-01T00:00:00Z',
    text: 'Earlier work used a real action on the affected phone flow to check the result.',
  }],
  cases: [{
    id: 'replay', group: 'newer-task', cutoff: '2026-12-02T00:00:00Z', outcomeSource: 'local:2',
    brief: 'A published article link must open the original document.', evidenceIds: ['earlier'],
    options: { A: 'Remove the link', B: 'Repair navigation', C: 'Rewrite the article' },
    expected: 'B', checkTerms: [['click', 'open'], ['original']],
  }],
});

test('allows attributable earlier evidence and rejects future, target or copied material', () => {
  const good = packet();
  assert.equal(validate(good).get('earlier').source, 'local:1');
  for (const change of [
    ({ evidence }) => { evidence[0].availableAt = '2026-12-02T00:00:00Z'; },
    ({ evidence, cases }) => { evidence[0].group = cases[0].group; },
    ({ evidence, cases }) => { evidence[0].source = cases[0].outcomeSource; },
    ({ evidence, cases }) => {
      cases[0].brief = 'Published articles should link to their original source so readers can check the quoted material easily.';
      evidence[0].text = cases[0].brief;
    },
  ]) {
    const bad = packet();
    change(bad);
    assert.throws(() => validate(bad), /Held-out case/);
  }
});

test('blocks the group of a different held-out case from retrieval', () => {
  const pack = packet();
  pack.cases.push({ ...pack.cases[0], id: 'different', group: 'older-task' });
  pack.evidence.push({ ...pack.evidence[0], id: 'independent', group: 'older-still' });
  pack.cases[1].evidenceIds = ['independent'];
  assert.throws(() => validate(pack), /held-out group/);
});

test('requires a correct choice and the observable check using the frozen option order', () => {
  const [item] = packet().cases;
  assert.deepEqual(grade(item, { choice: 'B', check: 'Click into the original' }),
    { choice: 'B', choiceCorrect: true, checkTermsMatched: true, choiceAndTermsMatched: true });
  assert.equal(grade(item, { choice: 'B', check: 'Run tests' }).choiceAndTermsMatched, false);
  assert.equal(grade(item, { choice: 'C', check: 'Open the original' }).choiceAndTermsMatched, false);
  assert.equal(grade(item, null).choiceAndTermsMatched, false);
});

test('blocks a different held-out outcome source even when it is given a new group', () => {
  const pack = packet();
  pack.cases.push({ ...pack.cases[0], id: 'different', group: 'second', outcomeSource: 'local:3' });
  pack.evidence[0].source = 'local:3';
  assert.throws(() => validate(pack), /Held-out case/);
});

test('accepts an installed local GGUF and rejects advertised remote models', () => {
  const installed = { digest: 'a'.repeat(64), details: { format: 'gguf' } };
  const detail = { details: { format: 'gguf' } };
  assert.equal(localGguf(installed, detail), true);
  assert.equal(localGguf({ ...installed, remote_host: 'remote' }, detail), false);
  assert.equal(localGguf(installed, { ...detail, remote_model: 'cloud' }), false);
  assert.equal(localGguf(installed, { details: { format: 'cloud' } }), false);
});
