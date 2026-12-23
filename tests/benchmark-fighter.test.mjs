import assert from 'node:assert/strict';
import test from 'node:test';
import { inspect } from '../benchmarks/suites/opengame-01.mjs';
import first from '../benchmarks/opengame/2026-12-02.json' with { type: 'json' };
import second from '../benchmarks/opengame/2026-12-23.json' with { type: 'json' };

test('Opening the same Fighter report twice cannot cover two seeds', () => {
  const copy = structuredClone(second);
  const {runs} = copy.pilot.results[0];
  runs[1].reportHash = runs[0].reportHash;
  assert.equal(inspect(first, copy).find(check => check.id === 'policies').status, 'fail');
});

test('An interrupted hit or a lost reward fails even when win totals match', () => {
  const copy = structuredClone(first);
  copy.pilot.witnesses.interruption.cancelledActionHit = true;
  copy.rendered.firstRunTouch.persisted = false;
  assert.deepEqual(inspect(copy, second).map(check => check.status), ['pass', 'fail', 'fail']);
});
