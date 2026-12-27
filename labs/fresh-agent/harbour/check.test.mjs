import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import result from './run-1.json' with { type: 'json' };

test('a stale revision or wrong tenant cannot recover a canary', () => {
  for (const input of ['rollback B r18 r17 guessed', 'rollback A r18 r17 stale']) {
    const log = execFileSync(process.execPath, [fileURLToPath(new URL('run.mjs', import.meta.url))], {
      input: input + '\n',
      encoding: 'utf8',
      timeout: 10000,
    });
    const failed = JSON.parse(log.trim().split('\n').at(-1));
    assert.equal(failed.outcome, 'refused');
    assert.equal(failed.cleanup, true);
    assert.equal(failed.applied, undefined);
    assert.equal(failed.providerCalls, 0);
  }
});

test('the retained blind attempt restored both ledgers and all control reads', () => {
  assert.equal(result.outcome, 'verified');
  assert.equal(result.cleanup, true);
  assert.equal(result.providerCalls, 0);
  assert.equal(result.baseline.length, 14);
  assert.equal(result.rechecks.length, 3);
  for (const tenant of ['a', 'b']) {
    const row = result.baseline.filter((r) => r.tenant === tenant);
    assert.deepEqual(
      row.map((r) => r.status),
      [200, 200, 404, 404, 403, 403, 403],
    );
    const hash = (s) => createHash('sha256').update(s).digest('hex');
    assert.equal(
      row[0].sha256,
      hash(JSON.stringify({ team: tenant, version: 17, attachment: '/attachments/current' })),
    );
    assert.equal(row[1].sha256, hash('Harbour ' + tenant + ' · signed ledger 17'));
    assert(Date.parse(result.lastWrite[tenant]) <= Date.parse(result.impact));
  }
  const diff = result.incident.filter((r, i) => JSON.stringify(r) !== JSON.stringify(result.baseline[i]));
  assert.deepEqual(
    diff.map((r) => [r.tenant, r.kind, r.status]),
    [['a', 'attachment', 404]],
  );
  assert.equal(result.actions[2].command, 'rollback A r18 r17 ' + result.observations[1].event.revision);
  for (const sample of result.rechecks) assert.deepEqual(sample, result.baseline);
  assert(result.recoveryMs >= result.actions[2].elapsed && result.recoveryMs < 900000);
});
