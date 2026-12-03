import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdir, open, readFile, realpath, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';

const COHORTS = new Map([
  ['pilot', {
    file: 'corpus.json',
    pin: '727ce8d30cf83a9423f6a4d2914efb11d4147b56b4792dce7442d2a1793ecad7',
  }],
  ['countermeasures', { file: 'countermeasure-1-corpus.json', pinFile: 'countermeasure-1.sha256', maxCents: 400 }],
  ['audit-1', { file: 'audit-1-corpus.json', pinFile: 'audit-1.sha256', maxCents: 1830, reserveCents: 270 }],
  ['stress-dose', { file: 'stress-dose-corpus.json', pinFile: 'stress-dose.sha256', maxCents: 1400, reserveCents: 400 }],
  ['stress-editorial', { file: 'stress-editorial-corpus.json', pinFile: 'stress-editorial.sha256', maxCents: 360, reserveCents: 400 }],
  ['position-context', { file: 'position-context-corpus.json', pinFile: 'position-context.sha256', maxCents: 2040, reserveCents: 15000 }],
  ['short-bursts', { file: 'short-bursts-corpus.json', pinFile: 'short-bursts.sha256', maxCents: 650, reserveCents: 400 }],
]);
const MODEL = 'pangram-4';
const VERSION = '4.1';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const API = 'https://text.external-api.pangram.com';
const TASK_ID = /^[A-Za-z0-9_-]{1,128}$/;
const LABELS = new Set(['AI', 'Human', 'Mixed']);
const FRACTIONS = ['fraction_ai', 'fraction_ai_assisted', 'fraction_human'];

class Stop extends Error {}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

export function preparePangramPilot(bytes, capCents) {
  return prepareCorpus(bytes, COHORTS.get('pilot').pin, capCents);
}

export function prepareCorpus(bytes, reviewedHash, capCents, reserveCents) {
  if (sha256(bytes) !== reviewedHash) throw new Stop('Corpus differs from the reviewed cohort');
  const corpus = JSON.parse(bytes);
  const records = corpus.records.map(({ id, sha256: hash, text, words }) => {
    // Pangram bills by started 100-word block. Use the largest of the pilot,
    // whitespace and letter/number counts to cover common segmentation differences.
    const budgetWords = Math.max(words, text.trim().split(/\s+/u).length, text.match(/[\p{L}\p{M}\p{N}]+/gu)?.length ?? 0);
    return { id, hash, text, budgetWords, plannedCents: 5 * Math.ceil(budgetWords / 100) };
  });
  const estimatedCents = records.reduce((total, row) => total + row.plannedCents, 0);
  if (capCents !== undefined && (!Number.isSafeInteger(capCents) || capCents < estimatedCents)) {
    throw new Stop('The stated cap is below the planned cost or is not a whole number of cents');
  }
  const plan = {
    corpusSha256: reviewedHash,
    model: MODEL,
    expectedVersion: VERSION,
    estimatedCents,
    capCents: capCents ?? null,
    ...(reserveCents === undefined ? {} : { reserveCents }),
    publicDashboardLink: false,
    documents: records.map(({ text, ...metadata }) => metadata),
  };
  return { plan, records };
}

function balanceCents(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,8})?$/.test(value)) return 0n;
  const [dollars, fraction = ''] = value.split('.');
  return BigInt(dollars) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
}

async function query(request, endpoint, body) {
  const submission = body !== undefined;
  let response;
  try {
    response = await request(endpoint, body);
  } catch {
    throw new Stop(submission ? 'Submission outcome unknown' : 'Pangram read failed');
  }
  if (response.status === 401) throw new Stop('Pangram authentication failed (401)');
  if (response.status === 402) throw new Stop('Pangram credits were insufficient (402)');
  if (response.status < 200 || response.status >= 300) {
    const status = Number.isInteger(response.status) ? ` (${response.status})` : '';
    throw new Stop(submission ? `Submission rejected or uncertain${status}` : `Pangram read failed${status}`);
  }
  return response.data;
}

function canonicalText(text) {
  return text.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

async function poll(request, record, taskId, append, pause) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    if (attempt) await pause(1_000);
    const data = await query(request, `/task/${taskId}`);
    const terminal = ['STAGE_SUCCESS', 'STAGE_FAILED'].includes(data?.stage);
    if (!data || (data.task_id !== undefined && data.task_id !== taskId) || (!terminal && data.task_id !== taskId)) {
      throw new Stop('Pangram response does not match the submitted task');
    }
    if (!terminal) {
      if (!/^STAGE_[A-Z_]+$/.test(data.stage)) throw new Stop('Pangram returned an invalid task stage');
      continue;
    }
    if (data.stage === 'STAGE_FAILED') {
      await append({ event: 'terminal', id: record.id, taskId, stage: data.stage, raw: data });
      return false;
    }
    let rejection;
    if (typeof data.text !== 'string' || canonicalText(data.text) !== canonicalText(record.text)) {
      rejection = 'Pangram analyzed text differs from the submitted document';
    } else if (data.dashboard_link) {
      rejection = 'Pangram returned an unexpected dashboard link';
    } else if (data.version !== VERSION || !LABELS.has(data.prediction_short) || !FRACTIONS.every((field) => (
      Number.isFinite(data[field]) && data[field] >= 0 && data[field] <= 1
    ))) {
      rejection = 'Pangram returned an unexpected model version, label or fraction';
    }
    if (rejection) {
      await append({ event: 'invalid-terminal', id: record.id, taskId, reason: rejection, raw: data });
      throw new Stop(rejection);
    }
    await append({
      event: 'terminal', id: record.id, taskId, stage: data.stage,
      prediction_short: data.prediction_short, version: data.version,
      fraction_ai: data.fraction_ai, fraction_ai_assisted: data.fraction_ai_assisted,
      fraction_human: data.fraction_human,
      submittedSha256: record.hash, analyzedSha256: sha256(data.text), raw: data,
    });
    return true;
  }
  throw new Stop('Polling stopped at its attempt limit');
}

export async function runPangramPilot({ plan, records }, { mode = 'plan', autoRefillOff, prepaidOnly, request, journal, pause = wait }) {
  if (mode === 'plan') return plan;
  if (mode === 'resume') {
    const events = await journal.read();
    if (events[0]?.plan?.corpusSha256 !== plan.corpusSha256 || events[0]?.plan?.expectedVersion !== VERSION) {
      throw new Stop('Receipt does not match the reviewed pilot');
    }
    const pending = events.findLast((row) => row.event === 'submitting');
    const submitted = events.find((row) => row.id === pending?.id && row.event === 'submitted');
    const record = records.find((item) => item.id === submitted?.id && item.hash === pending?.sha256);
    const complete = events.some((row) => row.id === pending?.id && ['terminal', 'invalid-terminal'].includes(row.event));
    if (!record || complete || typeof submitted?.taskId !== 'string' || !TASK_ID.test(submitted.taskId)) {
      throw new Stop('No known pending task to resume; review the private receipt');
    }
    return { completed: Number(await poll(request, record, submitted.taskId, journal.append, pause)) };
  }
  const fundedMode = autoRefillOff || (prepaidOnly && plan.reserveCents > 0);
  if (mode !== 'preflight' && (mode !== 'apply' || !fundedMode || plan.capCents === null)) {
    throw new Stop('Apply requires --cap-cents and --auto-refill-off');
  }

  const requiredCents = (plan.capCents ?? plan.estimatedCents) + (plan.reserveCents ?? 0);
  const balance = await query(request, '/balance');
  const startingCents = balanceCents(balance?.available_balance_usd);
  if (startingCents < BigInt(requiredCents)) {
    throw new Stop('Available Pangram credits do not cover the stated cap and reserve');
  }
  const catalog = await query(request, '/models');
  if (!Array.isArray(catalog?.models) || !catalog.models.includes(plan.model)) {
    throw new Stop('The Pangram account does not list the required series');
  }
  if (mode === 'preflight') {
    return { mode, sufficientCredits: true, modelSeriesAvailable: plan.model, requiredCents, submissions: 0 };
  }
  await journal.begin({ event: 'plan', plan, ...(autoRefillOff ? { autoRefillOff: true } : { prepaidOnly: true }) });
  let completed = 0;
  for (const record of records) {
    await journal.append({ event: 'submitting', id: record.id, sha256: record.hash });
    try {
      const submitted = await query(request, '/task', { text: record.text, model: plan.model, public_dashboard_link: false });
      const taskId = submitted?.task_id;
      if (typeof taskId !== 'string' || !TASK_ID.test(taskId)) throw new Stop('Submission outcome unknown: missing or invalid task ID');
      await journal.append({ event: 'submitted', id: record.id, taskId });
      if (await poll(request, record, taskId, journal.append, pause)) completed += 1;
    } catch (error) {
      await journal.append({ event: 'stopped', id: record.id, reason: error instanceof Stop ? error.message : 'Receipt write or run failed' });
      throw error;
    }
  }
  if (plan.reserveCents !== undefined) {
    const after = await query(request, '/balance');
    if (typeof after?.available_balance_usd !== 'string' || !/^\d+(?:\.\d{1,8})?$/.test(after.available_balance_usd)) {
      throw new Stop('Scoring finished but the closing balance was unavailable');
    }
    const balanceDeltaCents = Number(startingCents - balanceCents(after.available_balance_usd));
    await journal.append({ event: 'billing', balanceDeltaCents });
    return { completed, balanceDeltaCents };
  }
  return { completed };
}

export async function privateJournal(root, corpusSha256) {
  const directory = join(root, 'output', 'authorship-pangram');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const info = await lstat(directory);
  if (!info.isDirectory() || (info.mode & 0o077) !== 0 || await realpath(directory) !== directory) {
    throw new Stop('Use a private, real output/authorship-pangram directory (mode 0700)');
  }
  const file = join(directory, `${corpusSha256}.jsonl`);
  const rawFile = join(directory, `${corpusSha256}.raw.jsonl`);
  const lockPath = `${file}.lock`;
  const lock = await open(lockPath, 'wx', 0o600).catch(() => {
    throw new Stop('A private receipt lock already exists or could not be created');
  });
  async function write(path, flag, event) {
    if (flag === 'a') await verifyReceipt(path);
    const handle = await open(path, flag, 0o600).catch(() => {
      throw new Stop('Could not create or open the private receipt; apply is single-use');
    });
    try {
      await handle.writeFile(`${JSON.stringify({ at: new Date().toISOString(), ...event })}\n`);
      await handle.sync();
    } finally {
      await handle.close();
    }
  }
  async function verifyReceipt(path) {
    const info = await lstat(path);
    if (!info.isFile() || (info.mode & 0o077) !== 0) throw new Stop('Expected a private receipt file');
  }
  return {
    async begin(event) {
      await write(file, 'wx', event);
      await write(rawFile, 'wx', { event: 'plan', corpusSha256 });
    },
    async append({ raw, ...event }) {
      if (raw !== undefined) await write(rawFile, 'a', { event: event.event, id: event.id, taskId: event.taskId, raw });
      await write(file, 'a', event);
    },
    async read() {
      await verifyReceipt(file);
      return (await readFile(file, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    },
    async close() {
      await lock.close();
      await unlink(lockPath);
    },
  };
}

export function createRequester(key) {
  return async (endpoint, body) => {
    const headers = { 'x-api-key': key };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${API}${endpoint}`, {
      method: body === undefined ? 'GET' : 'POST', headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(10_000),
    });
    const data = response.ok ? await response.json() : null;
    return { status: response.status, data };
  };
}

async function main() {
  const { values } = parseArgs({ options: {
    preflight: { type: 'boolean' }, apply: { type: 'boolean' }, resume: { type: 'boolean' }, help: { type: 'boolean' },
    'cap-cents': { type: 'string' }, 'auto-refill-off': { type: 'boolean' }, 'key-file': { type: 'string' },
    cohort: { type: 'string' },
  } });
  if (values.help) {
    console.log(`Usage: node benchmarks/authorship/pangram.mjs [--cap-cents CENTS] [--cohort ${[...COHORTS.keys()].join('|')}]`);
    console.log('Read-only entitlement and credit check: --preflight [--cap-cents CENTS]');
    console.log('Apply once: --apply --cap-cents CENTS --auto-refill-off');
    console.log('Poll a known existing task: --resume');
    console.log('Live modes read PANGRAM_KEY from the inherited environment or an explicit --key-file PATH.');
    console.log('Private receipt: output/authorship-pangram/. The cap is a local estimate using published prices.');
    return;
  }
  const modes = ['preflight', 'apply', 'resume'].filter((mode) => values[mode]);
  if (modes.length > 1) throw new Stop('Choose one of preflight, apply or resume');
  const mode = modes[0] ?? 'plan';
  if (values['cap-cents'] !== undefined && !/^\d+$/.test(values['cap-cents'])) {
    throw new Stop('Cap must be given in whole US cents');
  }
  const capCents = values['cap-cents'] === undefined ? undefined : Number(values['cap-cents']);
  const root = await realpath(ROOT);
  const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  const cohort = values.cohort ?? 'pilot';
  const registration = COHORTS.get(cohort);
  if (!registration) throw new Stop('Unknown registered cohort');
  if (registration.maxCents !== undefined && capCents > registration.maxCents) {
    throw new Stop(`The registered ${cohort} cap is ${registration.maxCents} US cents`);
  }
  const readCommitted = (path) => execFileSync('git', ['show', `${source}:benchmarks/authorship/${path}`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
  const bytes = readCommitted(registration.file);
  const reviewedHash = registration.pin ?? readCommitted(registration.pinFile).toString().trim();
  const pilot = prepareCorpus(bytes, reviewedHash, capCents, registration.reserveCents);
  if (mode === 'plan') {
    console.log(JSON.stringify({ mode: 'plan', source, ...pilot.plan }, null, 2));
    return;
  }
  if (values.apply && (capCents === undefined || !values['auto-refill-off'])) {
    throw new Stop('Apply requires --cap-cents and --auto-refill-off');
  }
  const key = values['key-file']
    ? parseEnv(await readFile(resolve(values['key-file']), 'utf8')).PANGRAM_KEY
    : process.env.PANGRAM_KEY;
  if (!key) throw new Stop('PANGRAM_KEY is unavailable in the selected environment or file');
  const request = createRequester(key);
  if (mode === 'preflight') {
    console.log(JSON.stringify(await runPangramPilot(pilot, { mode, request })));
    return;
  }

  const journal = await privateJournal(root, pilot.plan.corpusSha256);
  try {
    pilot.plan.source = source;
    const result = await runPangramPilot(pilot, {
      mode, autoRefillOff: values['auto-refill-off'], request, journal,
    });
    console.log(JSON.stringify({ ...result, receiptDirectory: 'output/authorship-pangram/' }));
    const expected = values.apply ? pilot.records.length : 1;
    if (result.completed !== expected) process.exitCode = 1;
  } finally {
    await journal.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Stop ? error.message : 'Pangram runner stopped; check the committed corpus and private receipt');
    process.exitCode = 1;
  });
}
