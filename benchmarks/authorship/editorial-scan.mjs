import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import { createRequester, prepareCorpus, privateJournal, runPangramPilot } from './pangram.mjs';

const VERSION = '4.1';
const MODEL = 'pangram-4.1';
const FILE = /^[a-z0-9][a-z0-9._-]{0,126}\.txt$/i;
const ID = /^[a-z0-9][a-z0-9._-]{0,95}$/i;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

function integer(value, name, min, max) {
  const number = Number(value);
  if (!/^\d+$/.test(value ?? '') || !Number.isSafeInteger(number) || number < min || number > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max}`);
  }
  return number;
}

export async function prepareEditorialScan(manifestPath, cap, target) {
  const directory = await realpath(dirname(manifestPath));
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const { revision, samples } = manifest;
  if (typeof revision !== 'string' || !ID.test(revision) ||
      !Array.isArray(samples) || !samples.length || samples.length > 100) {
    throw new Error('Provide an identified revision and 1 to 100 prose samples');
  }

  const seen = new Set();
  const records = [];
  const excluded = [];
  for (const { id, file } of samples) {
    if (!ID.test(id ?? '') || seen.has(id) || !FILE.test(file ?? '')) {
      throw new Error('Use unique sample IDs and plain .txt files alongside the manifest');
    }
    seen.add(id);
    const path = join(directory, file);
    const fileInfo = await lstat(path);
    if (!fileInfo.isFile() || fileInfo.size > 100_000) {
      throw new Error('Sample files must be local regular files of at most 100 KB');
    }
    const text = (await readFile(path, 'utf8')).trim();
    const words = text.split(/\s+/u).filter(Boolean).length;
    const metadata = { id, words, sha256: sha256(text) };
    if (words < 50) {
      excluded.push({ ...metadata, reason: 'Fewer than 50 words' });
      continue;
    }
    if (words > 5000) throw new Error(`${id} exceeds 5,000 words. Declare comparable sections in the manifest.`);
    records.push({ ...metadata, text });
  }

  const bytes = JSON.stringify({ revision, records, excluded, model: MODEL, target });
  const batch = prepareCorpus(bytes, sha256(bytes), cap, 1000);
  Object.assign(batch.plan, { revision, model: MODEL, expectedVersion: VERSION, reviewTargetPercent: target, excluded });
  return batch;
}

export function summarizeEditorialScan(plan, events) {
  const scores = new Map(events.filter(({ event }) => event === 'terminal').map((row) => [row.id, row]));
  const results = plan.documents.map(({ id, hash, budgetWords }) => {
    const row = scores.get(id);
    if (row?.stage !== 'STAGE_SUCCESS') return { id, sha256: hash, status: row?.stage ?? 'pending' };
    const { fraction_ai: ai, fraction_ai_assisted: assisted, fraction_human: human, prediction_short: label } = row;
    const combined = Math.min(1, ai + assisted);
    const percent = combined * 100;
    return {
      id, sha256: hash, budgetWords, label, ai, assisted, human, combinedPercent: percent,
      withinTarget: combined <= plan.reviewTargetPercent / 100, nativeHuman: label === 'Human',
    };
  });
  return { plan, results, balanceDeltaCents: events.findLast(({ event }) => event === 'billing')?.balanceDeltaCents ?? null };
}

async function main() {
  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      apply: { type: 'boolean' }, resume: { type: 'boolean' }, report: { type: 'boolean' },
      'cap-cents': { type: 'string' }, 'target-percent': { type: 'string', default: '20' },
      'key-file': { type: 'string' },
    },
  });
  const modes = [args.apply, args.resume, args.report].filter(Boolean);
  if (positionals.length !== 1 || modes.length > 1) {
    throw new Error('Usage: editorial-scan.mjs manifest.json [--apply | --resume | --report] [--cap-cents N] [--target-percent N] [--key-file PATH]');
  }
  const cap = args['cap-cents'] === undefined ? undefined : integer(args['cap-cents'], 'Cap in US cents', 1, 10000);
  const target = integer(args['target-percent'], 'Target percent', 0, 100);
  const batch = await prepareEditorialScan(resolve(positionals[0]), cap, target);
  if (!modes.length) {
    console.log(JSON.stringify(batch.plan, null, 2));
    return;
  }
  if (!batch.records.length) throw new Error('The manifest holds no eligible prose samples');
  if (args.apply && cap === undefined) throw new Error('Apply requires an explicit cap in US cents');
  const root = await realpath(fileURLToPath(new URL('../../', import.meta.url)));
  const journal = await privateJournal(root, batch.plan.corpusSha256);
  try {
    if (!args.report) {
      const key = args['key-file'] ? parseEnv(await readFile(resolve(args['key-file']), 'utf8')).PANGRAM_KEY : process.env.PANGRAM_KEY;
      if (!key) throw new Error('PANGRAM_KEY is unavailable');
      // The core runner requires an explicit capped run and checks prepaid balance plus
      // a reserve above that cap before the first submission.
      const result = await runPangramPilot(batch, {
        mode: args.apply ? 'apply' : 'resume', prepaidOnly: true, request: createRequester(key), journal,
      });
      if (result.completed !== (args.apply ? batch.records.length : 1)) process.exitCode = 1;
    }
    const events = await journal.read();
    const savedPlan = events[0]?.plan;
    if (savedPlan?.corpusSha256 !== batch.plan.corpusSha256 || savedPlan.expectedVersion !== VERSION) {
      throw new Error('Receipt does not match the frozen inputs and target');
    }
    console.log(JSON.stringify(summarizeEditorialScan(savedPlan, events), null, 2));
  } finally {
    await journal.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
