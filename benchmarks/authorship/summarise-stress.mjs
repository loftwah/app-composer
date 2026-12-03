import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const local = (name) => new URL(name, import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = async (name) => JSON.parse(await readFile(local(name)));
const labels = ['Human', 'Mixed', 'AI'];
const fields = ['fraction_human', 'fraction_ai_assisted', 'fraction_ai'];
const mean = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

function wilson95(successes, total) {
  if (!total) return null;
  const z = 1.959963984540054;
  const rate = successes / total;
  const scale = 1 + z ** 2 / total;
  const center = (rate + z ** 2 / (2 * total)) / scale;
  const radius = z * Math.sqrt(rate * (1 - rate) / total + z ** 2 / (4 * total ** 2)) / scale;
  return [Math.max(0, center - radius), Math.min(1, center + radius)];
}

function rates(rows) {
  const scored = rows.filter(({ status }) => status === 'scored');
  const counts = Object.fromEntries(labels.map((label) => [label, scored.filter((row) => row.label === label).length]));
  const total = scored.length;
  return {
    planned: rows.length, scored: total, ...counts,
    humanRate: total ? counts.Human / total : null,
    humanWilson95: wilson95(counts.Human, total),
    humanZeroUpper95: total && counts.Human === 0 ? 1 - 0.05 ** (1 / total) : null,
  };
}

async function cohort(name) {
  const bytes = await readFile(local(`${name}-corpus.json`));
  const sha256 = digest(bytes);
  if ((await readFile(local(`${name}.sha256`), 'utf8')).trim() !== sha256) {
    throw Error(`Corpus pin mismatch: ${name}`);
  }
  const { records } = JSON.parse(bytes);
  const events = (await readFile(local(`../../output/authorship-pangram/${sha256}.jsonl`), 'utf8'))
    .trim().split('\n').map(JSON.parse);
  const plan = events[0];
  const bill = events.at(-1);
  if (plan.event !== 'plan' || plan.plan.corpusSha256 !== sha256 || bill.event !== 'billing'
      || events.some(({ event }) => !['plan', 'submitting', 'submitted', 'terminal', 'billing'].includes(event))) {
    throw Error(`Incomplete or invalid receipt: ${name}`);
  }
  const terminals = events.filter(({ event }) => event === 'terminal');
  const byId = new Map(terminals.map((row) => [row.id, row]));
  if (terminals.length !== records.length || byId.size !== records.length) {
    throw Error(`Receipt membership mismatch: ${name}`);
  }
  return {
    source: plan.plan.source, model: plan.plan.model, version: plan.plan.expectedVersion, sha256,
    openedAt: plan.at, closedAt: bill.at, balanceDeltaCents: bill.balanceDeltaCents,
    rows: records.map(({ id, sha256: rowHash }) => {
      const result = byId.get(id);
      if (!result) throw Error(`Missing receipt for ${id}`);
      if (result.stage === 'STAGE_FAILED') return { id, status: 'failed' };
      if (result.stage !== 'STAGE_SUCCESS' || result.submittedSha256 !== rowHash || result.version !== plan.plan.expectedVersion
          || !labels.includes(result.prediction_short) || !fields.every((field) => (
            Number.isFinite(result[field]) && result[field] >= 0 && result[field] <= 1
          ))) {
        throw Error(`Invalid result for ${id}`);
      }
      return {
        id, status: 'scored', label: result.prediction_short, at: result.at,
        submittedSha256: result.submittedSha256, analyzedSha256: result.analyzedSha256,
        ...Object.fromEntries(fields.map((field) => [field, result[field]])),
      };
    }),
    records,
  };
}

const [dose, edits, original, editorial, provenance] = await Promise.all([
  cohort('stress-dose'), cohort('stress-editorial'), readJson('audit-1-evidence.json'),
  readJson('stress-editorial-summary.json'), readJson('stress-provenance-demo.json'),
]);
const doseCases = dose.rows.map((result, index) => {
  const { pair, aiWords, aiPosition, knownAiCharacterFraction } = dose.records[index];
  const fractionsSum = fields.reduce((sum, field) => sum + result[field], 0);
  const estimate = Math.abs(fractionsSum - 1) <= 0.005 ? result.fraction_ai + result.fraction_ai_assisted : null;
  return { ...result, pair, aiWords, aiPosition, knownAiCharacterFraction, estimate };
});
const doseGroups = Object.entries(Object.groupBy(doseCases, ({ aiWords }) => aiWords)).map(([aiWords, rows]) => {
  const estimates = rows.filter(({ estimate }) => estimate !== null);
  const errors = estimates.map(({ estimate, knownAiCharacterFraction }) => estimate - knownAiCharacterFraction);
  const position = Object.fromEntries(['first', 'last'].map((value) => [value, rates(rows.filter((row) => row.aiPosition === value))]));
  return {
    aiWords: Number(aiWords), share: Number(aiWords) / 140, ...rates(rows),
    shareEstimateCount: estimates.length, meanAbsoluteCharacterShareError: mean(errors.map(Math.abs)),
    signedMeanCharacterShareError: mean(errors),
    ...(rows.some(({ aiPosition }) => aiPosition !== null) ? { position } : {}),
  };
});
if (original.pangram.version !== edits.version) throw Error('Original editorial controls use a different model');
const editCases = edits.rows.map((result, index) => {
  const { parentId, sourceOrigin, condition } = edits.records[index];
  const parent = original.pangram.observations[parentId];
  if (!parent || parent.status !== 'scored') throw Error(`Missing scored parent ${parentId}`);
  return { ...result, parentId, sourceOrigin, condition, parentLabel: parent.label };
});
const editGroups = ['Human', 'AI'].map((sourceOrigin) => {
  const sourceCases = editCases.filter((row) => row.sourceOrigin === sourceOrigin);
  const completePairs = Object.values(Object.groupBy(sourceCases, ({ parentId }) => parentId))
    .filter((rows) => rows.length === 2 && rows.every(({ status }) => status === 'scored'));
  return {
    sourceOrigin, registeredParents: 8, completePairs: completePairs.length,
    groups: ['ordinary', 'preserve'].map((condition) => ({
      condition, attempted: 8, ...rates(sourceCases.filter((row) => row.condition === condition)),
      matched: rates(completePairs.flat().filter((row) => row.condition === condition)),
    })),
  };
});
const metadata = ({ rows, records, ...rest }) => rest;
await writeFile(local('stress-evidence.json'), JSON.stringify({
  schema: 1, dose: { ...metadata(dose), groups: doseGroups, rows: doseCases },
  editorial: { ...metadata(edits), groups: editGroups, exclusions: editorial.exclusions, rows: editCases },
  provenance,
}, null, 2) + '\n');
