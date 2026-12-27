// Run from the repository root with the locked dev dependencies installed.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.chdir(fileURLToPath(new URL("../../", import.meta.url)));
const base = '3a6c4a7ebca445c1229ca4b38dcf4e9ca7de6d67';
const show = path => execFileSync('git', ['show', base + ':' + path]);
const suite = JSON.parse(show('benchmarks/suites/flow-01.json'));
const results = JSON.parse(show('benchmarks/results/latest.json'));
const bad = [null, 1, false, '', [], {}, ...Object.keys(suite).map(key => ({ ...suite, [key]: null })),
  { ...suite, requirements: { ...suite.requirements, spendMicro: 1 } },
  { ...suite, checks: [...suite.checks, suite.checks[0]] },
  { ...suite, limits: [1] }];
const inputs = [
  [suite], [suite, { results }], [suite, { results: { ...results, source: 'a'.repeat(40) } }],
  [suite, { results: {} }], ...bad.map(input => [input]),
];
const root = mkdtempSync(join(tmpdir(), 'kit-replay-'));
try {
  let expected;
  for (const variant of ['base', 'a', 'b']) {
    const dir = join(root, variant);
    mkdirSync(dir);
    const file = 'benchmark-suite.mjs';
    writeFileSync(join(dir, file), show('src/lib/' + file));
    if (variant !== 'base') {
      const patch = readFileSync(new URL(variant + '.patch', import.meta.url));
      execFileSync('git', ['apply', '--include=benchmark-suite.mjs', '-p3'], { input: patch, cwd: dir });
    }
    const api = await import(pathToFileURL(join(dir, file)));
    const actual = inputs.map(args => api.validateBenchmarkSuite(...args));
    assert.ok(actual[1].ok && actual[1].summary.evidenceState === 'recorded');
    assert.ok(actual.slice(4).every(result => !result.ok));
    expected ??= actual;
    assert.deepEqual(actual, expected);
    writeFileSync(join(dir, 'probe.mts'), `
import { validateBenchmarkSuite } from './benchmark-suite.mjs';
declare const raw: unknown;
const { ok, summary } = validateBenchmarkSuite(raw);
if (ok) summary.checks.map(check => check.module.toLowerCase());
else {
  // @ts-expect-error A non-object can still have a null summary.
  summary.id;
}
`);
    const run = spawnSync('node_modules/.bin/tsc', ['--ignoreConfig', '--strict', '--allowJs', '--noEmit',
      '--module', 'nodenext', '--skipLibCheck', join(dir, 'probe.mts')], { encoding: 'utf8' });
    if (run.error) throw run.error;
    if (variant === 'base') {
      assert.equal(run.status, 2, run.stderr);
      assert.match(run.stdout, /TS18047.*summary/);
      assert.equal(run.stdout.match(/error TS/g).length, 1);
    } else assert.equal(run.status, 0, run.stdout + run.stderr);
    console.log(variant, actual.length, 'complete returns matched. TypeScript exit', run.status);
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
