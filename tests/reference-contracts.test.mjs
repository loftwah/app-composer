import test from 'node:test';
import assert from 'node:assert/strict';
import {errors} from '../scripts/check-references.mjs';
import {run} from '../benchmarks/suites/appearance-skin.mjs';

test('local links and script examples resolve in the right package', () => {
  const text = [
    '[docs](../README.md#setup) [missing](../missing.md) [external](https://example.org)',
    '```sh', 'cd labs/self-use-club/app', 'pnpm db:seed', '```',
    '`pnpm test:core` and `pnpm db:seed`',
  ].join('\n');
  assert.deepEqual(errors('docs/example.md', text), [
    'docs/example.md:1 missing target ../missing.md',
    'docs/example.md:6 unknown script db:seed',
  ]);
});

test('the portable appearance example works with the current schema and compiler', () => {
  const results = run();
  assert.ok(results.length);
  assert.deepEqual(results.filter(result => result.status !== 'pass'), []);
});
