import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const local = (name) => new URL(name, import.meta.url);
const digest = (value) => createHash('sha256').update(value).digest('hex');
const bytes = await readFile(local('short-bursts-corpus.json'));
const pin = (await readFile(local('short-bursts.sha256'), 'utf8')).trim();
if (digest(bytes) !== pin) throw Error('Corpus pin mismatch');
const { records } = JSON.parse(bytes);
const events = (await readFile(local(`../../output/authorship-pangram/${pin}.jsonl`), 'utf8'))
  .trim().split('\n').map(JSON.parse);
const [opening] = events;
const closing = events.at(-1);
const terminals = events.filter(({ event }) => event === 'terminal');
const byId = new Map(terminals.map((event) => [event.id, event]));
if (opening.event !== 'plan' || opening.plan.corpusSha256 !== pin
    || closing.event !== 'billing' || terminals.length !== records.length || byId.size !== records.length) {
  throw Error('Incomplete or inconsistent short-context receipt');
}
const rows = records.map(({ id, parent, origin, condition, sha256 }) => {
  const result = byId.get(id);
  if (!result || result.stage !== 'STAGE_SUCCESS' || result.version !== '4.1'
      || result.submittedSha256 !== sha256 || !['Human', 'Mixed', 'AI'].includes(result.prediction_short)) {
    throw Error(`Invalid terminal event for ${id}`);
  }
  return {
    id, parent, origin, condition, submittedSha256: sha256, analyzedSha256: result.analyzedSha256,
    label: result.prediction_short, ai: result.fraction_ai,
    assisted: result.fraction_ai_assisted, human: result.fraction_human,
  };
});
const groups = ['Human', 'AI'].flatMap((origin) => ['prefix55', 'first75', 'second75', 'joined150'].map((condition) => {
  const cases = rows.filter((row) => row.origin === origin && row.condition === condition);
  const counts = Object.fromEntries(['Human', 'Mixed', 'AI'].map((label) =>
    [label, cases.filter((row) => row.label === label).length]));
  return { origin, condition, scored: cases.length, counts };
}));
const transitions = Object.entries(Object.groupBy(rows, ({ parent }) => parent)).map(([parent, group]) => {
  const labels = Object.fromEntries(group.map(({ condition, label }) => [condition, label]));
  return { parent, origin: group[0].origin, first75: labels.first75,
    second75: labels.second75, joined150: labels.joined150,
    changed: labels.first75 !== labels.joined150 || labels.second75 !== labels.joined150 };
});
await writeFile(local('short-bursts-evidence.json'), JSON.stringify({
  schema: 1, model: opening.plan.model, version: opening.plan.expectedVersion,
  openedAt: opening.at, closedAt: closing.at, corpusSha256: pin, source: opening.plan.source,
  balanceDeltaCents: closing.balanceDeltaCents, groups, transitions, rows,
}, null, 2) + '\n');
