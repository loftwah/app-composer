import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const local = (name) => new URL(name, import.meta.url);
const read = (name) => readFile(local(name), 'utf8');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const labels = ['Human', 'Mixed', 'AI'];
const fields = ['fraction_human', 'fraction_ai_assisted', 'fraction_ai'];

const corpus = await read('position-context-corpus.json');
const corpusSha256 = digest(corpus);
assert.equal((await read('position-context.sha256')).trim(), corpusSha256);
const { edition, protocolSha256, records } = JSON.parse(corpus);
assert.equal(digest(await read('position-context-protocol.md')), protocolSha256);

const journal = await read(`../../output/authorship-pangram/${corpusSha256}.jsonl`);
const [opening, ...events] = journal.trim().split('\n').map(JSON.parse);
const billing = events.pop();
assert.equal(opening.event, 'plan');
assert.equal(opening.autoRefillOff, true);
const { documents, model, expectedVersion, source, capCents } = opening.plan;
assert.match(source, /^[a-f0-9]{40}$/);
assert.equal(opening.plan.corpusSha256, corpusSha256);
assert.equal(expectedVersion, '4.1');
assert.equal(billing.event, 'billing');
assert(Number.isSafeInteger(billing.balanceDeltaCents) && billing.balanceDeltaCents > 0 && billing.balanceDeltaCents <= capCents);
assert.equal(documents.length, records.length);
assert.equal(events.length, records.length * 3);

const byId = new Map(records.map((row) => [row.id, row]));
const taskIds = new Set();
const scored = documents.map(({ id, hash }, index) => {
  const record = byId.get(id);
  assert.equal(hash, record.sha256);
  assert.equal(digest(record.text), hash);
  const [request, submission, result] = events.slice(index * 3, index * 3 + 3);
  assert.deepEqual([request.event, submission.event, result.event], ['submitting', 'submitted', 'terminal']);
  assert.deepEqual([request.id, submission.id, result.id], [id, id, id]);
  assert.equal(request.sha256, hash);
  assert(result.taskId && !taskIds.has(result.taskId));
  assert.equal(submission.taskId, result.taskId);
  taskIds.add(result.taskId);
  assert.equal(result.stage, 'STAGE_SUCCESS');
  assert.equal(result.submittedSha256, hash);
  assert.equal(result.version, expectedVersion);
  assert(labels.includes(result.prediction_short));
  for (const field of fields) assert(Number.isFinite(result[field]) && result[field] >= 0 && result[field] <= 1);
  const { pair, words, share, aiWords, position, priorId, aiSpanUtf16 } = record;
  return {
    id, pair, words, share, aiWords, position, aiSpanUtf16, priorId, label: result.prediction_short,
    submittedSha256: hash, analyzedSha256: result.analyzedSha256,
    ...Object.fromEntries(fields.map((field) => [field, result[field]])),
  };
});

const byCondition = new Map(scored.map((row) => [`${row.pair}:${row.words}:${row.share}:${row.position}`, row]));
assert.equal(byCondition.size, records.length);
const families = [...new Set(records.map((row) => row.pair))].sort();
assert.equal(families.length, 17);
const counts = (rows) => Object.fromEntries(labels.map((label) => [label, rows.filter((row) => row.label === label).length]));

function compare(a, b) {
  const first = counts(a);
  const second = counts(b);
  const both = a.filter((row, i) => row.label === 'Human' && b[i].label === 'Human').length;
  const firstOnly = first.Human - both;
  const secondOnly = second.Human - both;
  const discordant = firstOnly + secondOnly;
  let term = 0.5 ** discordant;
  let tail = term;
  for (let i = 1; i <= Math.min(firstOnly, secondOnly); i++) {
    term *= (discordant - i + 1) / i;
    tail += term;
  }
  return {
    first, second, both, firstOnly, secondOnly,
    neither: a.length - firstOnly - secondOnly - both,
    discordant, exactTwoSidedP: Math.min(1, 2 * tail),
  };
}

const group = (words, share, position) => families.map((pair) => byCondition.get(`${pair}:${words}:${share}:${position}`));
const position = [140, 180].flatMap((words) => [10, 25].map((share) => ({
  words, share, ...compare(group(words, share, 'first'), group(words, share, 'last')),
})));
const length = [10, 25].flatMap((share) => ['first', 'last'].map((side) => ({
  share, position: side, ...compare(group(140, share, side), group(180, share, side)),
})));

const historical = JSON.parse(await read('stress-evidence.json')).dose;
const original = new Map(historical.rows.map((row) => [row.id, row]));
const repeats = scored.filter((row) => row.priorId !== null).map((row) => {
  const prior = original.get(row.priorId);
  assert.equal(prior.status, 'scored');
  assert.equal(prior.submittedSha256, row.submittedSha256);
  const changedFields = fields.filter((field) => prior[field] !== row[field]);
  return {
    id: row.id, priorId: row.priorId, previous: prior.label, current: row.label,
    previousAiOrAssisted: prior.fraction_ai + prior.fraction_ai_assisted,
    currentAiOrAssisted: row.fraction_ai + row.fraction_ai_assisted,
    changedFields,
  };
});
assert.equal(repeats.length, 34);
const evidence = {
  schema: 1, edition, source, corpusSha256, protocolSha256, model, version: expectedVersion,
  openedAt: opening.at, closedAt: billing.at, balanceDeltaCents: billing.balanceDeltaCents,
  families: families.length, scans: scored.length, position, length,
  historical: {
    source: historical.source, version: historical.version, corpusSha256: historical.sha256,
    repeated: repeats.length,
    changedLabels: repeats.filter((row) => row.previous !== row.current).length,
    changedFractions: repeats.filter((row) => row.changedFields.length > 0).length,
    rows: repeats,
  },
  rows: scored,
};
await writeFile(local('position-context-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
const { rows, historical: { rows: repeatRows, ...repeatSummary }, ...summary } = evidence;
console.log(JSON.stringify({ ...summary, historical: repeatSummary }, null, 2));
