import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { preparePangramPilot, runPangramPilot } from './pangram.mjs';

const corpus = await readFile(new URL('./corpus.json', import.meta.url));
const taskId = '123e4567-e89b-12d3-a456-426614174000';
const task = `/task/${taskId}`;
const ok = (data) => ({ status: 200, data });

function scenario(responses = {}, capCents = 120) {
  const pilot = preparePangramPilot(corpus, capCents);
  const calls = [];
  const events = [];
  const options = {
    mode: 'apply',
    autoRefillOff: true,
    async request(path, body) {
      calls.push(path);
      if (path === '/task') {
        assert.equal(body.model, 'pangram-4');
        assert.equal(body.public_dashboard_link, false);
        assert.equal(body.text === pilot.records[0].text, true);
      }
      const reply = responses[path];
      if (typeof reply === 'function') return reply();
      if (reply) return reply;
      if (path === '/balance') return ok({ available_balance_usd: '1.20000' });
      if (path === '/models') return ok({ models: ['default', 'pangram-4'] });
      if (path === '/task') return ok({ task_id: taskId });
      return ok({
        stage: 'STAGE_SUCCESS', text: pilot.records[0].text.replace(/\s+/gu, ' '),
        version: '4.1', prediction_short: 'Mixed', fraction_ai: 0.1, fraction_ai_assisted: 0.3, fraction_human: 0.6,
      });
    },
    journal: {
      begin(event) {
        assert.equal(events.length, 0);
        events.push(event);
      },
      append(event) { events.push(event); },
      read() { return events; },
    },
    pause: async () => {},
  };
  const firstDocument = { ...pilot, records: pilot.records.slice(0, 1) };
  return { pilot, firstDocument, options, calls, events };
}

test('estimates the pinned corpus dry, without a request, text output or an underfunded plan', async () => {
  const { pilot } = scenario();
  const plan = await runPangramPilot(pilot, {});
  assert.equal(plan.estimatedCents, 120);
  assert.equal(plan.documents.length, 12);
  assert.equal(plan.documents.some((document) => 'text' in document), false);
  assert.throws(() => preparePangramPilot(corpus, 119), /cap/);
  assert.throws(() => preparePangramPilot(Buffer.concat([corpus, Buffer.from('\n')])), /Corpus differs/);
});

test('requires explicit mode, cap, auto-refill acknowledgement and an adequate balance', async () => {
  const { firstDocument, options, calls } = scenario({ '/balance': ok({ available_balance_usd: '1.19999' }) });
  await assert.rejects(runPangramPilot(firstDocument, { ...options, autoRefillOff: false }), /auto-refill-off/);
  await assert.rejects(runPangramPilot({ ...firstDocument, plan: { capCents: null } }, options), /cap-cents/);
  assert.deepEqual(calls, []);
  await assert.rejects(runPangramPilot(firstDocument, options), /credits do not cover/);
  assert.deepEqual(calls, ['/balance']);
});

test('preflight performs credit and model reads only, with no journal or submissions', async () => {
  const { pilot, options, calls, events } = scenario();
  const status = await runPangramPilot(pilot, { ...options, mode: 'preflight', journal: undefined });
  assert.deepEqual(status, { mode: 'preflight', sufficientCredits: true, modelSeriesAvailable: 'pangram-4', requiredCents: 120, submissions: 0 });
  assert.deepEqual(calls, ['/balance', '/models']);
  assert.deepEqual(events, []);
});

test('reserves unspent funds before submitting and records only the final debit', async () => {
  const { firstDocument, options, calls, events } = scenario();
  firstDocument.plan.reserveCents = 10;
  await assert.rejects(runPangramPilot(firstDocument, options), /cap and reserve/);
  assert.deepEqual(calls, ['/balance']);
  assert.deepEqual(events, []);

  const request = options.request;
  let balances = 0;
  options.request = (path, body) => path === '/balance'
    ? ok({ available_balance_usd: ++balances === 1 ? '1.30000' : '1.20000' })
    : request(path, body);
  assert.deepEqual(await runPangramPilot(firstDocument, options), { completed: 1, balanceDeltaCents: 10 });
  assert.deepEqual(events.at(-1), { event: 'billing', balanceDeltaCents: 10 });
  assert.equal(balances, 2);
});

test('checks the exposed model series, uses the official task shape, and keeps a correlated native receipt', async () => {
  const { firstDocument, options, calls, events } = scenario();
  assert.deepEqual(await runPangramPilot(firstDocument, options), { completed: 1 });
  assert.deepEqual(calls, ['/balance', '/models', '/task', task]);
  const { raw, ...safe } = events.at(-1);
  assert.equal('text' in safe, false);
  assert.equal(safe.event, 'terminal');
  assert.equal(safe.version, '4.1');
  assert.equal(safe.prediction_short, 'Mixed');
  assert.deepEqual([safe.fraction_ai, safe.fraction_ai_assisted, safe.fraction_human], [0.1, 0.3, 0.6]);
  assert.equal(raw.stage, 'STAGE_SUCCESS');
  assert.equal(safe.submittedSha256 === firstDocument.records[0].hash, true);
  assert.match(safe.analyzedSha256, /^[a-f0-9]{64}$/);
  await assert.rejects(runPangramPilot(firstDocument, options));
  assert.equal(calls.filter((path) => path === '/task').length, 1);
});

test('stops all submission on a 401, 402 or uncertain POST and cannot resume an unknown ID', async () => {
  for (const [response, error] of [
    [{ status: 401 }, /401/],
    [{ status: 402 }, /402/],
    [{ status: 503 }, /503/],
    [ok({}), /unknown/],
    [() => { throw new Error('simulated opaque failure'); }, /outcome unknown/],
  ]) {
    const { pilot, options, calls, events } = scenario({ '/task': response });
    await assert.rejects(runPangramPilot(pilot, options), error);
    assert.deepEqual(calls, ['/balance', '/models', '/task']);
    assert.equal(events.at(-1).event, 'stopped');
    await assert.rejects(runPangramPilot(pilot, { ...options, mode: 'resume' }), /No known pending task/);
    assert.deepEqual(calls, ['/balance', '/models', '/task']);
  }
});

test('fails closed on changed task identity, text or version and accepts documented terminal failure', async () => {
  for (const [reply, error] of [
    [{ stage: 'STAGE_PREPROCESSING', task_id: 'wrong' }, /match the submitted task/],
    [{ stage: 'STAGE_SUCCESS', text: 'Different text.' }, /analyzed text differs/],
    [{ stage: 'STAGE_SUCCESS', text: JSON.parse(corpus).records[0].text, version: '4.0' }, /unexpected model version/],
  ]) {
    const { pilot, options, calls, events } = scenario({ [task]: ok(reply) });
    await assert.rejects(runPangramPilot(pilot, options), error);
    assert.deepEqual(calls, ['/balance', '/models', '/task', task]);
    assert.equal(events.some(({ event }) => event === 'terminal'), false);
    if (reply.stage === 'STAGE_SUCCESS') {
      assert.deepEqual(events.find(({ event }) => event === 'invalid-terminal').raw, reply);
    }
  }
  const { firstDocument, options, events } = scenario({ [task]: ok({ stage: 'STAGE_FAILED' }) });
  assert.deepEqual(await runPangramPilot(firstDocument, options), { completed: 0 });
  assert.equal(events.at(-1).stage, 'STAGE_FAILED');
});

test('bounds polling and resumes with GET on the recorded task only', async () => {
  const { pilot, options, calls, events } = scenario({
    [task]: ok({ task_id: taskId, stage: 'STAGE_PREPROCESSING' }),
  });
  await assert.rejects(runPangramPilot(pilot, options), /attempt limit/);
  assert.equal(calls.filter((path) => path === task).length, 12);
  const beforeResume = calls.length;
  const request = options.request;
  options.request = (path, body) => {
    assert.equal(body, undefined);
    return request(path, body);
  };
  await assert.rejects(runPangramPilot(pilot, { ...options, mode: 'resume' }), /attempt limit/);
  assert.deepEqual(calls.slice(beforeResume), Array(12).fill(task));
  assert.equal(events.filter((event) => event.event === 'submitted').length, 1);
});
