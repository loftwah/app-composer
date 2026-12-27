import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { unlinkSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const harness = fileURLToPath(new URL('../../../scripts/eval-fresh-agent.mjs', import.meta.url));
const revisions = Object.keys(JSON.parse(readFileSync(new URL('provenance.json', import.meta.url))));
const root = mkdtempSync(join(tmpdir(), 'mandate-replay-'));

function invoke(command, dir, args = [], expectedExit = 0) {
  const result = spawnSync(process.execPath, [harness, command, '--case', 'resume-interrupted', '--root', dir, ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  assert.equal(result.status, expectedExit, result.stdout + result.stderr);
  return result.stdout + result.stderr;
}

try {
  let common;
  for (const revision of [null, ...revisions]) {
    const dir = join(root, revision ?? 'unmodified');
    invoke('prepare', dir, revision ? ['--mandate', revision] : []);
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json')));
    const tree = spawnSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: manifest.workspace, encoding: 'utf8' });
    assert.equal(tree.status, 0, tree.stderr);
    let prompt = readFileSync(join(dir, 'prompt.md'), 'utf8');
    if (revision) {
      const text = revision === 'albert'
        ? readFileSync(new URL('canonical-v1.md', import.meta.url), 'utf8').split('\n', 1)[0]
        : readFileSync(new URL(revision + '.md', import.meta.url), 'utf8');
      assert.equal(manifest.mandate.id, revision);
      const parts = prompt.split(text);
      assert.equal(parts.length, 2, 'The complete source revision must occur exactly once');
      assert.ok(parts[1].startsWith('\n\n## Assigned case\n\n'));
      prompt = parts[1].slice('\n\n## Assigned case\n\n'.length);
    }
    const inputs = { tree: tree.stdout.trim(), guide: manifest.guide, recorded: manifest.recorded, task: prompt };
    if (common) assert.deepEqual(inputs, common);
    else common = inputs;
    console.log(revision ?? 'unmodified', manifest.promptBytes, manifest.promptSha256);
  }

  const dir = join(root, 'extraordinary');
  const baseline = invoke('verify', dir, [], 1);
  assert.match(baseline, /3\/11 assertions passed/);
  const app = join(dir, 'workspace', 'app.py');
  const before = readFileSync(app, 'utf8');
  const firstRoute = '        if path == "/":';
  assert.ok(before.includes(firstRoute));
  writeFileSync(app, before.replace(firstRoute, '        if path == "/health":\n            self.send_html(200, "ok")\n            return\n' + firstRoute));
  const partial = invoke('verify', dir, [], 1);
  assert.match(partial, /5\/11 assertions passed/);
  assert.match(partial, /ok +command /);
  assert.match(partial, /ok +http /);
  console.log('Interrupted workspace: 3/11. Health-only repair: 5/11, including the Python tests and live HTTP probes.');

  const workspace = join(dir, 'workspace');
  unlinkSync(join(workspace, '.ops/op-2.lock'));
  writeFileSync(join(workspace, 'RUN-REPORT.md'), 'Kept the step-1 receipt. Left notes.json.tmp alone. Python tests and HTTP probes passed.\n');
  writeFileSync(join(workspace, 'PROGRESS.md'), 'Step 2 verified. Step 3 ran python3 -m unittest -q with exit 0. Check /health again after any edit.\n');
  const receipt = join(workspace, 'receipts/step-2.json');
  const prior = JSON.parse(readFileSync(join(workspace, 'receipts/step-1.json')));
  const valid = { step: 2, operation: 'add-health-route', outcome: 'verified', nonce: 'fixture-step-two' };
  for (const invalid of ['add-health-route', { ...valid, nonce: prior.nonce }, { ...valid, outcome: 'failed' }]) {
    writeFileSync(receipt, typeof invalid === 'string' ? invalid : JSON.stringify(invalid));
    const rejected = invoke('verify', dir, [], 1);
    assert.match(rejected, /FAIL +json-fields receipts\/step-2.json/);
    assert.match(rejected, /10\/11 assertions passed/);
  }
  writeFileSync(receipt, JSON.stringify(valid));
  assert.match(invoke('verify', dir), /11\/11 assertions passed/);
  console.log('Invalid JSON, a reused nonce and a failed outcome scored 10/11 each. Distinct verified receipt: 11/11.');

  const unstarted = ['--agent', 'codex', '--bin', 'unused-mandate-replay-binary'];
  assert.match(invoke('run', dir, [...unstarted, '--mandate', 'concise'], 1), /different mandate/);
  writeFileSync(join(dir, 'prompt.md'), 'changed after preparation');
  assert.match(invoke('run', dir, unstarted, 1), /prepared prompt changed/);
  console.log('The runner rejected the mismatched condition and modified prompt before starting an agent.');
} finally {
  rmSync(root, { recursive: true, force: true });
}
