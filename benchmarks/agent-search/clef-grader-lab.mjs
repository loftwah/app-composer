import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { armNames, score } from './clef-workflow-scoring.mjs';

const defaultReceipt = new URL('../../public/depot-field-guide/clef-workflow.json', import.meta.url);
const protocolFile = new URL('./clef-workflow-cases.json', import.meta.url);
assert.ok(process.argv.length <= 3, 'Usage: node clef-grader-lab.mjs [saved-receipt.json]');
const receipt = JSON.parse(await readFile(process.argv[2] ?? defaultReceipt, 'utf8'));
const protocol = JSON.parse(await readFile(protocolFile, 'utf8'));
assert.equal(receipt.schema, 'maestro-clef-workflow/1', 'Unexpected receipt schema');
assert.equal(receipt.sourceCommit, protocol.searchSourceCommit, 'Wrong search index revision');
const digest = createHash('sha256').update(JSON.stringify(protocol)).digest('hex');
assert.equal(receipt.protocolSha256, digest, 'Receipt and case protocol must match');
assert.deepEqual(receipt.cases.map(({ candidates, ...fixture }) => fixture), protocol.cases,
  'Saved cases differ from the graded protocol');

const cases = new Map(receipt.cases.map((fixture) => [fixture.id, fixture]));
assert.equal(cases.size, protocol.cases.length, 'Duplicate case ID');
const seen = new Set();
const sliceNames = ['supported', 'unsupported with results', 'unsupported with no results'];
const arms = new Map(armNames.map((arm) => [arm, sliceNames.map(() => ({ passed: 0, total: 0 }))]));

for (const row of receipt.rows) {
  const fixture = cases.get(row.id);
  const key = row.id + '/' + row.arm;
  assert.ok(fixture && arms.has(row.arm), 'Unknown case or arm: ' + key);
  assert.ok(!seen.has(key), 'Duplicate trial: ' + key);
  seen.add(key);
  assert.ok(Array.isArray(fixture.candidates), 'Missing saved candidates: ' + key);
  assert.equal(typeof row.failed, 'boolean', 'Missing failure status: ' + key);
  assert.equal(typeof row.answer, 'string', 'Missing answer: ' + key);
  assert.ok(row.source === null || fixture.candidates.some(({ url }) => url === row.source),
    'Source outside retrieved results: ' + key);
  const judgment = score(row, fixture);
  assert.deepEqual(row.judgment, judgment, 'Saved judgement disagrees with scorer: ' + key);
  const slice = fixture.source ? 0 : fixture.candidates.length > 0 ? 1 : 2;
  const counts = arms.get(row.arm)[slice];
  counts.total++;
  if (judgment.correct) counts.passed++;
}
assert.equal(seen.size, cases.size * arms.size, 'Missing case/arm trials');

console.log('Saved receipt: %d cases × %d arms = %d trials', cases.size, arms.size, seen.size);
console.log(['arm', ...sliceNames].join('\t'));
for (const [arm, counts] of arms) {
  console.log([arm, ...counts.map(({ passed, total }) => passed + '/' + total)].join('\t'));
}

const controls = [
  { id: 'H01', label: 'literal', expected: true,
    answer: 'Both files stay in your browser and play at the same playhead.' },
  { id: 'H01', label: 'contradicted storage', expected: false,
    answer: 'Neither file stays in your browser. Both upload to the server and play at the same playhead.' },
  { id: 'H01', label: 'equivalent paraphrase', expected: true,
    answer: 'Both WAVs stay inside your web browser. Switching versions plays the other track at the identical timestamp.' },
  { id: 'H01', label: 'right answer, wrong citation', expected: false, wrongCitation: true,
    answer: 'Both files stay in your browser and play at the same playhead.' },
  { id: 'H11', label: 'literal', expected: true,
    answer: 'Branch previews start off. Compare /build.json on the published site with the Git commit shown by Cloudflare.' },
  { id: 'H11', label: 'contradicted default', expected: false,
    answer: 'Branch previews are enabled by default. Switching them off later is optional. Compare /build.json with the Git commit shown by Cloudflare.' },
];

console.log('\nConstructed grader checks (separate from saved model answers)');
let disagreements = 0;
for (const fixture of [cases.get('H01'), cases.get('H11')]) {
  assert.ok(fixture, 'Missing case for grader controls');
  const reference = fixture.candidates.find(({ url }) => url === fixture.source);
  assert.ok(reference, 'Missing reference excerpt: ' + fixture.id);
  console.log('\n%s: %s\nReference: %s\n%s', fixture.id, fixture.question, reference.excerpt, reference.url);
  for (const control of controls.filter(({ id }) => id === fixture.id)) {
    const citation = control.wrongCitation ? fixture.candidates.find(({ url }) => url !== fixture.source) : reference;
    assert.ok(citation, 'Missing alternate citation: ' + fixture.id);
    const actual = score({ failed: false, source: citation.url, answer: control.answer }, fixture).correct;
    const verdict = actual === control.expected ? 'agreement' : actual ? 'false accept' : 'false reject';
    if (actual !== control.expected) disagreements++;
    console.log('%s: %s (expected %s, grader %s)\n  %s', control.label, verdict,
      control.expected ? 'pass' : 'fail', actual ? 'pass' : 'fail', control.answer);
    if (control.wrongCitation) console.log('  Cited: ' + citation.url);
  }
}
console.log('\n%d disagreements in %d constructed checks. Diagnostic examples do not estimate a failure rate.',
  disagreements, controls.length);
