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

import {readFileSync} from 'node:fs';
import {renderRolePack, renderRolePrompt, rolePacks} from '../src/lib/role-packs.ts';
import {validateAnnouncement} from '../scripts/delivery-channel.mjs';

test('published agent briefs and prompts match their typed source', () => {
  const read = file => readFileSync(new URL('../public/roles/v1/' + file, import.meta.url), 'utf8');
  for (const {id} of rolePacks) {
    assert.equal(read(id + '.md'), renderRolePack(id), id);
    assert.equal(read('prompts/' + id + '.txt'), renderRolePrompt(id), id);
  }
});

test('the documented delivery example passes the live validator', () => {
  const guide = readFileSync(new URL('../docs/delivery-channel.md', import.meta.url), 'utf8');
  const example = guide.match(/^```json\s+([\s\S]+?)^```/m);
  assert.ok(example);
  assert.equal(validateAnnouncement(JSON.parse(example[1])).stage, 'DOCS_TOOLING_DONE');
});
