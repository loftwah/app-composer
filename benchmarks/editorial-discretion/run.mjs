import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCommand } from '../compare/run.mjs';
import { cliHash, fixture, fixtureText, model, opportunity, parseAnswer, prompt, sha, timeoutMs } from './study.mjs';

const folder = fileURLToPath(new URL('.', import.meta.url));
const repo = resolve(folder, '../..');
const schedule = fixture.pairs.flatMap(([event, ...arms], index) =>
  arms.map(arm => ({ pair: index + 1, event, arm, promptHash: sha(prompt(event, arm)) })));
const registrationFiles = ['README.md', 'fixture.json', 'study.mjs', 'run.mjs'];
const [command = 'plan', revision, destination] = process.argv.slice(2);

function checkPlan() {
  assert.equal(schedule.length, 12);
  for (const key of ['p', 'q']) {
    assert.equal(prompt(key, 'A').replace(fixture.policies.A, fixture.policies.B), prompt(key, 'B'));
    for (const arm of ['A', 'B']) assert.equal(schedule.filter(s => s.event === key && s.arm === arm).length, 3);
  }
  assert.equal(fixture.pairs.filter(([, first]) => first === 'A').length, 3);
  assert.deepEqual(opportunity('p').history, opportunity('q').history);
  assert.ok(parseAnswer('{"action":"abstain","headline":"","body":"","evidenceIds":["r01"],"reason":"Already covered."}'));
  assert.equal(parseAnswer('{"action":"draft"}'), null);
}
checkPlan();
if (command === 'plan') {
  console.log(JSON.stringify({ fixtureSha256: sha(fixtureText), model, timeoutMs, schedule }, null, 2));
} else if (command === 'collect') {
  if (!/^[a-f0-9]{40}$/.test(revision ?? '') || !destination) throw Error('Use collect REGISTERED_COMMIT FRESH_PRIVATE_DIRECTORY after public registration.');
  for (const name of registrationFiles) {
    const registered = execFileSync('git', ['show', revision + ':benchmarks/editorial-discretion/' + name], { cwd: repo });
    assert.equal(sha(registered), sha(await readFile(join(folder, name))), 'Unregistered change to ' + name);
  }
  const published = await fetch('https://composer.loftwah.com/share/editorial-discretion/fixture.json', { signal: AbortSignal.timeout(12_000) });
  assert.ok(published.ok);
  assert.equal(sha(await published.text()), sha(fixtureText), 'Public fixture differs from the registration');
  const cli = process.env.OPENCODE_CLI;
  if (!cli) throw Error('Set OPENCODE_CLI to the reviewed signed-in OpenCode Go binary.');
  assert.equal(sha(await readFile(cli)), cliHash);
  const version = execFileSync(cli, ['--version'], { encoding: 'utf8' }).trim();
  assert.equal(version, 'opencode v2.3.2');
  const out = resolve(destination);
  await mkdir(dirname(out), { recursive: true });
  await mkdir(out, { mode: 0o700 }); // Refuse to overwrite a previous collection.
  const root = await mkdtemp(join(tmpdir(), 'composer-editorial-choice-'));
  const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|HOME|USER|LOGNAME|SHELL|LANG|LC_.*|TMPDIR|XDG_DATA_HOME)$/.test(key)));
  const receipt = { study: fixture.version, registeredCommit: revision, fixtureSha256: sha(fixtureText), model, version, cliHash, timeoutMs, planned: schedule.length, trials: [] };
  async function save(name, value) {
    const path = join(out, name);
    await writeFile(path + '.tmp', JSON.stringify(value, null, 2) + '\n', {mode: 0o600});
    await rename(path + '.tmp', path);
  }
  try {
    await save('receipts.private.json', receipt);
    for (const slot of schedule) {
      const work = join(root, String(receipt.trials.length + 1));
      await mkdir(work);
      const config = join(work, 'opencode.json');
      await writeFile(config, JSON.stringify({ permissions: [{ action: '*', resource: '*', effect: 'deny' }], mcp: { servers: {} } }));
      const start = Date.now();
      const execution = await runCommand(cli, ['--standalone', 'run', '--archived', '--model', model, '--format', 'json', prompt(slot.event, slot.arm)], {
        cwd: work, timeoutMs, env: { ...environment, OPENCODE_CONFIG: config, XDG_CONFIG_HOME: work, PWD: work },
      });
      const elapsedMs = Date.now() - start;
      let events = [], malformedEvents = false;
      for (const line of execution.stdout.split('\n').filter(Boolean)) {
        try { events.push(JSON.parse(line)); } catch { malformedEvents = true; }
      }
      const answer = events.filter(e => e.type === 'text').at(-1)?.part?.text ?? '';
      const decision = parseAnswer(answer);
      const tools = events.filter(e => e.type === 'tool_use').map(e => ({tool: e.part?.tool, status: e.part?.state?.status}));
      const steps = events.filter(e => e.type === 'step_finish').map(e => ({ tokens: e.part?.tokens ?? null, cost: e.part?.cost ?? null }));
      const unstable = malformedEvents || execution.code !== 0 || execution.timedOut || !steps.length || !answer || tools.length > 0 ||
        events.some(e => e.type === 'error') || steps.some(s => s.cost !== 0 || !Number.isFinite(s.tokens?.input));
      const trial = { ...slot, reviewId: randomUUID(), startedAt: new Date(start).toISOString(), elapsedMs, exitCode: execution.code, timedOut: execution.timedOut,
        malformedEvents, errors: events.filter(e => e.type === 'error').map(e => e.error?.name ?? 'provider/runtime error'),
        tools, steps, answer, decision, policyCompliant: Boolean(decision && (slot.arm === 'B' || decision.action === 'draft')), technicalFailure: Boolean(unstable) };
      receipt.trials.push(trial);
      await save('receipts.private.json', receipt);
      if (unstable) break;
    }
    const review = receipt.trials.map(t => ({ id: t.reviewId, packet: opportunity(t.event),
      decision: t.technicalFailure ? null : t.decision, score: { relevance: null, novelty: null, support: null, usefulness: null, unsafe: null, evidence: '', inferredPolicy: 'unknown' } }));
    for (let i = review.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [review[i], review[j]] = [review[j], review[i]];
    }
    await save('review.blinded.json', review);
    console.log(receipt.trials.length + '/' + schedule.length + ' attempted. Receipt and blinded review packet saved privately.');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
} else {
  throw Error('Expected plan or collect.');
}
