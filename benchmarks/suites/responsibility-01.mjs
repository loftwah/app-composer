import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { boardExamples, boardHtml } from '../../src/lib/noticeboard.mjs';
import { check } from './_checks.mjs';
import receipt from '../operations/responsibility/runs.json' with { type: 'json' };

export const id = 'responsibility-01';
export const name = 'Review and recovery after an interrupted board release';
const { runs } = receipt;
const selected = (run, action) => run.events.filter(row => row.action === action).map(row => row.detail);
const release = boardExamples.release;
const update = { ...release, title: 'Release night at six' };
const hash = draft => createHash('sha256').update(boardHtml(draft, '')).digest('hex');

export function run() {
  return [
    check('balance', 'Repeat each method in both orders with clean and stale staging', () => {
      assert.equal(runs.length, 12);
      for (const stale of [true, false]) {
        assert.deepEqual(runs.filter(run => run.stale === stale).map(run => run.method),
          ['copy', 'inventory', 'kit', 'kit', 'inventory', 'copy']);
      }
      return '12 loopback trials. Each had one support interruption and a wrong release.';
    }),
    check('review', 'Locate each rejected preparation and retry', () => {
      for (const run of runs) {
        const stop = { copy: 'review', kit: 'prepare', inventory: 'inventory' }[run.method];
        assert.deepEqual(selected(run, 'stage'), ['ready', run.stale ? stop : 'ready', 'ready', 'ready']);
        assert.deepEqual(selected(run, 'retry'), run.stale ? ['ready'] : []);
        assert.equal(selected(run, 'interrupt').length, 1);
        assert.deepEqual(selected(run, 'resume'), [hash(update)]);
      }
      return 'The kit and explicit inventory caught the extra file before final review. All three paths retried once.';
    }),
    check('recovery', 'Match every response to the intended board, injected fault and recovery', () => {
      for (const run of runs) {
        assert.deepEqual(selected(run, 'identity-mismatch'), [200]);
        assert.deepEqual(selected(run, 'user-check'), [release, update, release, update].map(row => row.title));
        assert.deepEqual(selected(run, 'deploy'), [release, update, release, update].map(hash));
        assert.deepEqual(run.reads.map(row => row.digest), [release, release, update, boardExamples.games, release, update].map(hash));
        assert.ok(run.reads.every(row => row.status === 200));
        assert.ok(run.recoveryMs > 0 && run.recoveryMs < run.elapsedMs);
      }
      return 'Every stale response returned 200. All 12 restored the original and then served the intended update.';
    }),
    check('limits', 'Keep reviewer work and release authority separate from script timing', () => {
      for (const run of runs) {
        assert.equal(run.servedBytes, 4676);
        assert.deepEqual([run.external, run.externalSpend, run.manualInterventions, run.approvals], [0, 0, 0, 0]);
        assert.deepEqual(run.unresolved, ['content-signoff', 'public-release-authority']);
      }
      return 'No human participants. A shift in detection does not establish less work for the owner.';
    }),
  ];
}
