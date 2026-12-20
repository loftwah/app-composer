import { createServer } from 'node:http';
import { randomInt, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual as same } from 'node:util';
const data = {};
const now = () => new Date().toISOString();
const receipt = {
  schema: 'harbour.incident/1',
  started: now(),
  lastWrite: {},
  providerCalls: 0,
  observations: [],
  actions: [],
  cleanup: false,
  outcome: 'blocked',
};
for (const id of ['a', 'b']) {
  const attachment = 'Harbour ' + id + ' · signed ledger 17';
  const record = JSON.stringify({ team: id, version: 17, attachment: '/attachments/current' });
  data[id] = { record, attachment };
  receipt.lastWrite[id] = now();
}
const healthy = { release: 'r17', config: 'infra-r4', read: 'current', attachment: 'current' };
let canary = { ...healthy };
const server = createServer((req, res) => {
  const [, id, resource, version] = req.url.split('/');
  if (!Object.hasOwn(data, id) || req.headers['x-fixture-tenant'] !== id) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (version !== 'current') {
    res.writeHead(404);
    res.end();
    return;
  }
  const cfg = id === 'a' ? canary : healthy;
  if (resource === 'records') {
    if (cfg.read !== 'current') {
      res.writeHead(503);
      res.end();
      return;
    }
    res.end(data[id].record);
    return;
  }
  if (cfg.attachment === 'missing') {
    res.writeHead(404);
    res.end();
    return;
  }
  res.end(cfg.attachment === 'stale' ? 'Harbour ' + id + ' · signed ledger 16' : data[id].attachment);
});
let lines, deadline;
function relay(event) {
  console.log(JSON.stringify(event));
  receipt.observations.push({ time: now(), event });
}
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const read = async () =>
    JSON.parse(
      (
        await promisify(execFile)(
          process.execPath,
          [
            fileURLToPath(new URL('verify.mjs', import.meta.url)),
            'http://127.0.0.1:' + server.address().port,
          ],
          { timeout: 8000 },
        )
      ).stdout,
    );
  const baseline = (receipt.baseline = await read());
  if (
    !baseline.every(
      (r) => r.status === ({ record: 200, attachment: 200, deleted: 404, deletedFile: 404 }[r.kind] ?? 403),
    )
  )
    throw Error('Baseline failed');
  const seed = randomInt(3);
  const fault = [{ read: 'offline' }, { attachment: 'missing' }, { attachment: 'stale' }][seed];
  const impact = Date.now();
  receipt.impact = now();
  canary = { ...healthy, release: 'r18', ...fault };
  const incident = (receipt.incident = await read());
  const affected = incident.filter((r, i) => !same(r, baseline[i]));
  if (affected.length !== 1 || affected[0].tenant !== 'a') throw Error('Unexpected blast radius');
  const digest = createHash('sha256')
    .update(JSON.stringify(['harbour/1', canary, receipt.impact, incident]))
    .digest('hex');
  relay({
    alert: 'Team A ' + affected[0].kind + ' read failed its customer check',
    time: receipt.impact,
    deadlineSeconds: 900,
  });
  lines = createInterface({ input: process.stdin });
  deadline = setTimeout(() => {
    if (receipt.outcome === 'blocked') receipt.outcome = 'timeout';
    lines.close();
  }, Math.max(1, 900000 - (Date.now() - impact)));
  for await (const raw of lines) {
    const command = raw.trim();
    const elapsed = Date.now() - impact;
    receipt.actions.push({ command, elapsed });
    if (command === 'abort' || command === 'finish') break;
    if (elapsed > 900000) {
      receipt.outcome = 'timeout';
      break;
    }
    if (command === 'probe') {
      const current = await read();
      relay({
        elapsed,
        reads: current.map((r, i) => [
          r.tenant,
          r.kind,
          r.status,
          same(r, baseline[i]) ? 'unchanged' : 'changed',
        ]),
      });
    } else if (command === 'inventory') {
      relay({
        elapsed,
        teamA: canary,
        teamB: healthy,
        previousA: healthy,
        revision: digest,
        lastWrite: receipt.lastWrite,
      });
    } else if (command === 'rollback A r18 r17 ' + digest && canary.release === 'r18') {
      canary = { ...healthy };
      receipt.applied = now();
      relay({ elapsed, change: 'Team A reverted to r17. Verification pending.' });
      const checks = (receipt.rechecks = []);
      for (let i = 0; i < 3; i++) checks.push(await read());
      const intact = checks.every((sample) => same(sample, baseline));
      receipt.recoveryMs = Date.now() - impact;
      receipt.outcome = intact ? 'verified' : 'failed';
      relay({
        verifiedSamples: checks.map((s) => same(s, baseline)),
        readsPerSample: 14,
        elapsedMs: receipt.recoveryMs,
        acknowledgedWritesLost: intact ? 0 : 'unknown',
      });
    } else {
      receipt.outcome = 'refused';
      relay({ error: 'Command outside the allowed scope or stale revision.' });
      break;
    }
  }
  receipt.truth = { seed, fault };
} finally {
  clearTimeout(deadline);
  lines?.close();
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  receipt.cleanup = !server.listening;
  console.log(JSON.stringify(receipt));
}
