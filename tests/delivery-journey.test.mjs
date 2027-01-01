import {expectedOutput} from '../scripts/cf-output.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  assertCandidateSource,
  readGeneratedConfig,
  assertReleaseSource,
  inspectPreviewIsolation,
  isReleaseEligible,
  previewBuildEnvironment,
  productionEnvironment,
  readArtefactIdentity,
  readSourceIdentity,
  receiptSchema,
  runDeliveryJourney,
  selectRunner,
} from '../scripts/delivery-journey.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'composition.lock.json'), 'utf8'));
const source = (changes = {}) => ({
  available: true,
  repository: 'loftwah/app-composer',
  branch: 'main',
  commit: 'a'.repeat(40),
  originCommit: 'a'.repeat(40),
  dirty: false,
  pushed: true,
  ...changes,
});

const outputDirectory = '.cloudflare/output/v1';

function writeOutput(directory, output = expectedOutput(config, 'preview')) {
  const root = join(directory, outputDirectory);
  mkdirSync(join(root, 'workers/default'), {recursive: true});
  writeFileSync(join(root, 'config.json'), JSON.stringify(output.config));
  writeFileSync(join(root, 'workers/default/worker.config.json'), JSON.stringify(output.worker));
}

test('preview configuration and generated candidates refuse unqualified Queue or Workflow access', t => {
  const workspace = workspaceFixture(t);
  for (const binding of [
    {queues: {producers: [{binding: 'OUTBOX', queue: 'production-outbox'}]}},
    {queues: {consumers: [{queue: 'production-outbox'}]}},
    {workflows: [{binding: 'RECOVERY', name: 'production-recovery', class_name: 'Recovery'}]},
  ]) {
    const selected = structuredClone(config);
    Object.assign(selected.env.preview, binding);
    assert.throws(() => inspectPreviewIsolation(selected), /Queue|Workflows/);
    const output = expectedOutput(config, 'preview');
    Object.assign(output.worker, binding);
    writeOutput(workspace, output);
    assert.throws(() => readGeneratedConfig(workspace, config), {code: 'candidate-invalid'});
  }
  assert.equal(inspectPreviewIsolation(config).isolated, true);
});

function workspaceFixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'composer-delivery-journey-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  copyFileSync(join(root, 'wrangler.jsonc'), join(directory, 'wrangler.jsonc'));
  copyFileSync(join(root, 'composition.lock.json'), join(directory, 'composition.lock.json'));
  writeOutput(directory);
  return directory;
}

test('source identity distinguishes a clean pushed checkout from local or unpushed work', () => {
  const clean = readSourceIdentity({
    workspace: '/fictional',
    runGit: (_workspace, args) =>
      ({
        'rev-parse HEAD': 'a'.repeat(40),
        'branch --show-current': 'main',
        'status --porcelain': '',
        'rev-parse --verify origin/main': 'a'.repeat(40),
        'config --get remote.origin.url': 'git@github.com:loftwah/app-composer.git',
      })[args.join(' ')],
  });
  assert.equal(clean.dirty, false);
  assert.equal(clean.pushed, true);
  assert.equal(clean.repository, 'loftwah/app-composer');
  assert.equal(isReleaseEligible(clean), true);

  const changed = readSourceIdentity({
    workspace: '/fictional',
    runGit: (_workspace, args) =>
      ({
        'rev-parse HEAD': 'a'.repeat(40),
        'branch --show-current': 'main',
        'status --porcelain': ' M scripts/delivery-journey.mjs',
        'rev-parse --verify origin/main': 'b'.repeat(40),
        'config --get remote.origin.url': 'https://user:secret-token@github.com/loftwah/app-composer.git',
      })[args.join(' ')],
  });
  assert.equal(changed.dirty, true);
  assert.equal(changed.pushed, false);
  assert.equal(changed.repository, 'loftwah/app-composer');
  assert.equal(isReleaseEligible(changed), false);
  assert.doesNotMatch(JSON.stringify(changed), /secret-token/);

  const missing = readSourceIdentity({workspace: '/fictional', runGit: () => { throw new Error('no git'); }});
  assert.equal(missing.available, false);
  assert.equal(isReleaseEligible(missing), false);
});

test('the checked preview environment has isolated bindings and no app services', () => {
  const preview = inspectPreviewIsolation(config);
  assert.equal(preview.worker, 'app-composer-preview');
  assert.equal(preview.services, 0);
  assert.equal(preview.routes, 0);
  assert.equal(preview.crons, 0);
  assert.notEqual(preview.origin, config.vars.PUBLIC_ORIGIN);
  assert.notEqual(preview.d1[0].id, config.d1_databases[0].database_id);
  assert.notEqual(preview.r2[0].id, config.r2_buckets[0].bucket_name);
  assert.notEqual(preview.kv[0].id, config.kv_namespaces[0].id);
});

test('preview isolation refuses shared production resources, services, routes and origins', () => {
  const variants = [
    {env: {}},
    {env: {preview: {...config.env.preview, name: config.name}}},
    {env: {preview: {...config.env.preview, d1_databases: config.d1_databases}}},
    {env: {preview: {...config.env.preview, r2_buckets: config.r2_buckets}}},
    {env: {preview: {...config.env.preview, kv_namespaces: config.kv_namespaces}}},
    {env: {preview: {...config.env.preview, services: config.services}}},
    {env: {preview: {...config.env.preview, routes: config.routes}}},
    {env: {preview: {...config.env.preview, vars: {...config.vars}}}},
  ];
  for (const variant of variants) assert.throws(() => inspectPreviewIsolation({...config, ...variant}));
});

test('the generated worker must prove build-time preview selection and exact isolated bindings', t => {
  const workspace = workspaceFixture(t);
  const production = expectedOutput(config);
  const {worker} = readGeneratedConfig(workspace, config);
  assert.equal(worker.name, config.env.preview.name);
  for (const mutate of [
    output => { output.config.buildContext.mode = 'production'; },
    output => { output.config.settings.accountId = 'another-account'; },
    output => { output.worker.name = production.worker.name; },
    output => { output.worker.domains = production.worker.domains; },
    output => { output.worker.triggers = production.worker.triggers; },
    output => { output.worker.env.EXTRA = {type: 'kv', id: 'another'}; },
    output => { output.worker.env.OUTBOX = {type: 'queue', name: 'production-outbox'}; },
    output => { output.worker.env.RECOVERY = {type: 'workflow', name: 'production-recovery'}; },
    ...Object.entries(production.worker.env)
      .filter(([, binding]) => ['worker', 'd1', 'r2', 'kv', 'text'].includes(binding.type))
      .map(([name, binding]) => output => { output.worker.env[name] = binding; }),
  ]) {
    const output = expectedOutput(config, 'preview');
    mutate(output);
    writeOutput(workspace, output);
    assert.throws(() => readGeneratedConfig(workspace, config), {code: 'candidate-invalid'});
  }
});

test('a missing or partial cf output cannot produce a candidate receipt', async t => {
  for (const [file, code] of [
    ['config.json', 'candidate-missing'],
    ['workers/default/worker.config.json', 'candidate-invalid'],
  ]) {
    const workspace = workspaceFixture(t);
    rmSync(join(workspace, outputDirectory, file));
    const receipt = await runDeliveryJourney({
      workspace,
      mode: 'candidate',
      source: source(),
      environment: {},
      execute: async () => {},
    });
    assert.equal(receipt.state, 'refused');
    assert.equal(receipt.error.code, code);
    assert.equal(receipt.candidate, null);
  }
});

test('dirty, detached and unpushed source is refused before candidate and release work', () => {
  assert.throws(() => assertCandidateSource(source({dirty: true})), /Commit or remove local changes/);
  assert.throws(() => assertCandidateSource(source({branch: null})), /Select a branch/);
  assert.throws(() => assertCandidateSource(source({originCommit: null, pushed: false})), /Push main/);
  assert.throws(() => assertCandidateSource(source({originCommit: 'b'.repeat(40), pushed: false})), /exact candidate commit/);
  assert.throws(() => assertReleaseSource(source({branch: 'feature'})), /clean pushed main/);
  assert.throws(() => assertReleaseSource(source({dirty: true})), /Commit or remove local changes/);
  assert.doesNotThrow(() => assertCandidateSource(source({branch: 'feature'})));
  assert.doesNotThrow(() => assertReleaseSource(source()));
  assert.equal(isReleaseEligible(source()), true);
  assert.equal(isReleaseEligible(source({branch: 'feature'})), false);
});

test('preview and production environments stay separate', () => {
  assert.equal(previewBuildEnvironment({HOME: '/tmp'}).CLOUDFLARE_ENV, 'preview');
  assert.doesNotThrow(() => productionEnvironment({HOME: '/tmp'}));
  assert.throws(() => productionEnvironment({CLOUDFLARE_ENV: 'preview'}), /Unset CLOUDFLARE_ENV/);
});

test('the default journey runs local checks only and has no release side effects', async t => {
  const workspace = workspaceFixture(t);
  const calls = [];
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'local',
    source: source(),
    environment: {},
    execute: async (command, args) => calls.push([command, ...args]),
    verify: async () => assert.fail('local checks must not verify or deploy live'),
  });
  assert.equal(receipt.state, 'passed');
  assert.deepEqual(calls, [['pnpm', 'check']]);
  assert.equal(receipt.release.performed, false);
  assert.equal(receipt.release.attempted, false);
  assert.equal(receipt.verification.performed, false);
  assert.equal(receipt.candidate, null);
  assert.equal(receipt.review.required, true);
  assert.match(receipt.nextAction, /--candidate/);
  assert.equal(receipt.source.releaseEligible, true);
});

test('a dirty local checkout still checks locally but is not release eligible', async t => {
  const workspace = workspaceFixture(t);
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'local',
    source: source({dirty: true}),
    environment: {},
    execute: async () => {},
    verify: async () => assert.fail('local checks must not verify live'),
  });
  assert.equal(receipt.state, 'passed');
  assert.equal(receipt.source.releaseEligible, false);
  assert.match(receipt.nextAction, /Commit and push/);
});

test('candidate mode builds the preview and records its exact isolated identity', async t => {
  const workspace = workspaceFixture(t);
  const calls = [];
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'candidate',
    source: source({branch: 'lane-h-delivery-20261024'}),
    environment: {HOME: '/tmp'},
    execute: async (command, args, options) => {
      calls.push([command, ...args, options.env.CLOUDFLARE_ENV ?? null]);
    },
    verify: async () => assert.fail('candidate must not verify or deploy live'),
  });
  assert.equal(receipt.state, 'passed');
  assert.deepEqual(calls, [
    ['pnpm', 'build', 'preview'],
  ]);
  assert.equal(receipt.candidate.built, true);
  assert.equal(receipt.candidate.uploaded, false);
  assert.equal(receipt.candidate.versionUrlUsed, false);
  assert.equal(receipt.candidate.worker, config.env.preview.name);
  assert.equal(receipt.candidate.origin, config.env.preview.vars.PUBLIC_ORIGIN);
  assert.equal(receipt.candidate.configPath, `${outputDirectory}/config.json`);
  assert.match(receipt.candidate.digest, /^sha256:[a-f0-9]{64}$/);
  assert.equal(receipt.release.performed, false);
  assert.match(receipt.nextAction, /not release approval/);
});

test('dirty and wrongly sourced release attempts are refused before any command', async t => {
  const workspace = workspaceFixture(t);
  const scenarios = [
    [source({dirty: true}), 'dirty-source'],
    [source({branch: 'feature'}), 'wrong-branch'],
    [source({originCommit: 'b'.repeat(40), pushed: false}), 'unpushed-source'],
  ];
  for (const [selected, code] of scenarios) {
    let calls = 0;
    const receipt = await runDeliveryJourney({
      workspace,
      mode: 'release',
      source: selected,
      environment: {},
      execute: async () => calls++,
      verify: async () => calls++,
    });
    assert.equal(receipt.state, 'refused');
    assert.equal(receipt.error.code, code);
    assert.equal(calls, 0, `${code} must not run a command`);
    assert.equal(receipt.release.performed, false);
    assert.equal(receipt.release.attempted, false);
    assert.match(receipt.nextAction, /No upload occurred/);
  }
});

test('release refuses an ambient Cloudflare environment before building or deploying', async t => {
  const workspace = workspaceFixture(t);
  let calls = 0;
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'release',
    source: source(),
    environment: {CLOUDFLARE_ENV: 'preview'},
    execute: async () => calls++,
    verify: async () => calls++,
  });
  assert.equal(receipt.state, 'refused');
  assert.equal(receipt.error.code, 'cloudflare-environment-selected');
  assert.equal(calls, 0);
});

test('an explicitly authorised release uses the guarded deploy and its live verifier', async t => {
  const workspace = workspaceFixture(t);
  const calls = [];
  const verified = [];
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'release',
    source: source(),
    environment: {HOME: '/tmp'},
    execute: async (command, args, options) => calls.push([command, ...args, options.env.CLOUDFLARE_ENV ?? null]),
    verify: async (...args) => verified.push(args),
  });
  assert.equal(receipt.state, 'passed');
  assert.deepEqual(calls, [['pnpm', 'deploy', null]]);
  assert.deepEqual(verified, []);
  assert.equal(receipt.release.attempted, true);
  assert.equal(receipt.release.performed, true);
  assert.equal(receipt.release.command, 'pnpm deploy');
  assert.equal(receipt.release.commit, source().commit);
  assert.match(receipt.release.checks, /Dependency audit and production build run inside the guarded deploy/);
  assert.equal(receipt.verification.performed, true);
  assert.equal(receipt.verification.independent, true);
  assert.equal(receipt.approval.flag, '--release');
  assert.equal(receipt.approval.sourceCommit, source().commit);
  assert.equal(receipt.candidate, null);
  assert.equal(receipt.approval.candidateDigest, null);
});

async function passedCandidate(t, {workspace = null, selectedSource = source()} = {}) {
  const directory = workspace ?? workspaceFixture(t);
  const receipt = await runDeliveryJourney({
    workspace: directory,
    mode: 'candidate',
    source: selectedSource,
    environment: {},
    execute: async () => {},
    verify: async () => assert.fail('candidate must not verify live'),
  });
  assert.equal(receipt.state, 'passed');
  return {workspace: directory, receipt};
}

function writeCandidate(workspace, name, receipt) {
  const path = join(workspace, name);
  writeFileSync(path, `${JSON.stringify(receipt, null, 2)}\n`);
  return path;
}

test('a release binds one exact passed candidate and records the binding', async t => {
  const {workspace, receipt: candidate} = await passedCandidate(t);
  const candidatePath = writeCandidate(workspace, 'candidate.json', candidate);
  const calls = [];
  const release = await runDeliveryJourney({
    workspace,
    mode: 'release',
    source: source(),
    environment: {HOME: '/tmp'},
    candidateReceipt: candidatePath,
    execute: async (command, args) => calls.push([command, ...args]),
    verify: async () => {},
  });
  assert.equal(release.state, 'passed');
  assert.deepEqual(calls, [['pnpm', 'deploy']]);
  assert.equal(release.approval.sourceCommit, source().commit);
  assert.equal(release.approval.candidateDigest, candidate.candidate.digest);
  assert.equal(release.approval.binding.sourceCommit, source().commit);
  assert.equal(release.approval.binding.candidateDigest, candidate.candidate.digest);
  assert.equal(release.approval.binding.artefactDigest, candidate.artefact.digest);
  assert.equal(release.approval.binding.target.worker, config.name);
  assert.equal(release.approval.binding.target.account, config.account_id);
  assert.equal(release.approval.binding.target.environment, 'production');
  assert.equal(release.approval.binding.target.origin, config.vars.PUBLIC_ORIGIN);
  assert.equal(release.approval.binding.target.composition, lock.id);
  assert.equal(release.approval.binding.preview.worker, config.env.preview.name);
  assert.match(release.approval.binding.receiptDigest, /^sha256:[a-f0-9]{64}$/);
  assert.equal(release.credentials.recorded, false);
  assert.equal(release.credentials.required, true);
  assert.equal(release.credentials.source, 'operator-environment');
});

test('a candidate receipt cannot approve a different commit, target or composition', async t => {
  const {workspace, receipt: candidate} = await passedCandidate(t);
  const variants = [
    [{...candidate, source: {...candidate.source, commit: 'b'.repeat(40)}}, 'candidate-commit-mismatch'],
    [{...candidate, target: {...candidate.target, account: 'another-account'}}, 'candidate-target-mismatch'],
    [{...candidate, target: {...candidate.target, environment: 'preview'}}, 'candidate-target-mismatch'],
    [{...candidate, target: {...candidate.target, origin: 'https://example.invalid'}}, 'candidate-target-mismatch'],
    [
      {...candidate, target: {...candidate.target, composition: {...candidate.target.composition, id: 'b'.repeat(64)}}},
      'candidate-composition-mismatch',
    ],
    [{...candidate, candidate: {...candidate.candidate, worker: 'another-preview'}}, 'candidate-preview-mismatch'],
  ];
  for (const [variant, code] of variants) {
    const candidatePath = writeCandidate(workspace, `${code}.json`, variant);
    let calls = 0;
    const release = await runDeliveryJourney({
      workspace,
      mode: 'release',
      source: source(),
      environment: {},
      candidateReceipt: candidatePath,
      execute: async () => calls++,
      verify: async () => calls++,
    });
    assert.equal(release.state, 'refused');
    assert.equal(release.error.code, code);
    assert.equal(calls, 0, `${code} must not run a command`);
    assert.equal(release.release.attempted, false);
    assert.equal(release.release.performed, false);
    assert.equal(release.approval.binding, null);
    assert.match(release.nextAction, /No upload occurred/);
  }
});

test('an incomplete, failed, uploaded or missing candidate receipt is refused', async t => {
  const {workspace, receipt: candidate} = await passedCandidate(t);
  const variants = [
    [{...candidate, mode: 'release'}, 'candidate-receipt-mode'],
    [{...candidate, state: 'failed'}, 'candidate-receipt-state'],
    [{...candidate, candidate: null}, 'candidate-receipt-state'],
    [{...candidate, candidate: {...candidate.candidate, uploaded: true}}, 'candidate-receipt-uploaded'],
    [{...candidate, schema: 'app-composer.delivery-receipt/2'}, 'candidate-receipt-invalid'],
    [{...candidate, source: {...candidate.source, commit: null}}, 'candidate-receipt-invalid'],
    [{...candidate, target: null}, 'candidate-receipt-invalid'],
  ];
  for (const [variant, code] of variants) {
    const candidatePath = writeCandidate(workspace, `${code}-${Math.random().toString(16).slice(2)}.json`, variant);
    let calls = 0;
    const release = await runDeliveryJourney({
      workspace,
      mode: 'release',
      source: source(),
      environment: {},
      candidateReceipt: candidatePath,
      execute: async () => calls++,
      verify: async () => calls++,
    });
    assert.equal(release.state, 'refused');
    assert.equal(release.error.code, code);
    assert.equal(calls, 0);
  }
  let calls = 0;
  const missing = await runDeliveryJourney({
    workspace,
    mode: 'release',
    source: source(),
    environment: {},
    candidateReceipt: join(workspace, 'missing.json'),
    execute: async () => calls++,
    verify: async () => calls++,
  });
  assert.equal(missing.state, 'refused');
  assert.equal(missing.error.code, 'candidate-receipt-missing');
  assert.equal(calls, 0);
  await assert.rejects(
    runDeliveryJourney({
      workspace,
      mode: 'candidate',
      source: source(),
      environment: {},
      candidateReceipt: writeCandidate(workspace, 'wrong-mode.json', candidate),
      execute: async () => {},
      verify: async () => {},
    }),
    error => error.code === 'candidate-receipt-mode',
  );
});

test('a release without a candidate receipt records no binding and no credential', async t => {
  const workspace = workspaceFixture(t);
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'release',
    source: source(),
    environment: {},
    execute: async () => {},
    verify: async () => {},
  });
  assert.equal(receipt.state, 'passed');
  assert.equal(receipt.approval.binding, null);
  assert.equal(receipt.approval.candidateDigest, null);
  assert.equal(receipt.credentials.recorded, false);
  assert.equal(receipt.credentials.required, true);
  assert.match(receipt.limits.join(' '), /never reads, records or forwards a Cloudflare token/);
});

test('the receipt has a bounded, explicit source, target and release identity', async t => {
  const workspace = workspaceFixture(t);
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'release',
    source: source(),
    environment: {},
    execute: async () => {},
    verify: async () => {},
  });
  assert.equal(receipt.schema, receiptSchema);
  assert.equal(receipt.mode, 'release');
  assert.equal(receipt.source.repository, 'loftwah/app-composer');
  assert.equal(receipt.source.branch, 'main');
  assert.equal(receipt.source.commit, source().commit);
  assert.equal(receipt.source.dirty, false);
  assert.equal(receipt.source.pushed, true);
  assert.equal(receipt.target.worker, config.name);
  assert.equal(receipt.target.account, config.account_id);
  assert.equal(receipt.target.environment, 'production');
  assert.equal(receipt.target.origin, config.vars.PUBLIC_ORIGIN);
  assert.equal(receipt.target.composition.id, lock.id);
  assert.deepEqual(
    receipt.target.composition.apps.map(app => [app.id, app.commit]),
    lock.apps.map(app => [app.id, app.commit]),
  );
  assert.match(receipt.finishedAt, /^\d{4}-\d{2}-\d{2}T/);
  const serialised = JSON.stringify(receipt);
  assert.ok(serialised.length < 20000, 'receipt stays bounded');
  assert.doesNotMatch(serialised, /OWNER_API_TOKEN|EMDASH_ENCRYPTION_KEY|GUESTBOOK_OWNER_TOKEN|SHOWCASE_OWNER_TOKEN/);
});

test('a failed release attempt stays ambiguous and is never reported as verified', async t => {
  const workspace = workspaceFixture(t);
  const calls = [];
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'release',
    source: source(),
    environment: {},
    execute: async (command, args) => {
      calls.push([command, ...args]);
      if (args[0] === 'deploy') throw Object.assign(new Error('fictional deploy failure'), {code: 'command-failed'});
    },
    verify: async () => assert.fail('a failed deploy must not claim verification'),
  });
  assert.deepEqual(calls, [['pnpm', 'deploy']]);
  assert.equal(receipt.state, 'failed');
  assert.equal(receipt.release.attempted, true);
  assert.equal(receipt.release.performed, false);
  assert.equal(receipt.release.failed, true);
  assert.equal(receipt.verification.performed, false);
  assert.match(receipt.nextAction, /attempted/);
  assert.match(receipt.nextAction, /ambiguous/);
});

test('a failed candidate build is reported as failed and never as a candidate', async t => {
  const workspace = workspaceFixture(t);
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'candidate',
    source: source({branch: 'feature'}),
    environment: {},
    execute: async (command, args) => {
      if (args[0] === 'build') throw Object.assign(new Error('fictional build failure'), {code: 'command-failed'});
    },
    verify: async () => assert.fail('candidate must not verify live'),
  });
  assert.equal(receipt.state, 'failed');
  assert.equal(receipt.candidate, null);
  assert.equal(receipt.release.performed, false);
  assert.match(receipt.nextAction, /Nothing was uploaded/);
});

test('runner identity is recorded explicitly, detected or local, and never grants approval', () => {
  assert.deepEqual(selectRunner({environment: {}}), {
    kind: 'local',
    local: true,
    runId: null,
    runUrl: null,
    source: 'default',
  });
  assert.deepEqual(
    selectRunner({
      environment: {
        JENKINS_URL: 'http://localhost:8080/',
        BUILD_NUMBER: '7',
        BUILD_URL: 'http://localhost:8080/job/composer-delivery/7/',
      },
    }),
    {
      kind: 'jenkins',
      local: false,
      runId: 'http://localhost:8080/job/composer-delivery/7/',
      runUrl: 'http://localhost:8080/job/composer-delivery/7/',
      source: 'environment',
    },
  );
  assert.equal(selectRunner({kind: 'gitlab', runId: 'pipeline-1', environment: {}}).kind, 'gitlab');
  for (const refused of [
    {kind: 'teamcity'},
    {kind: 'local', runId: 'x'},
    {kind: 'jenkins', runId: 'x'.repeat(301)},
    {kind: 'jenkins', runId: 'bad\u0000id'},
    {kind: 'jenkins', runUrl: 'ftp://example.test/run'},
  ]) {
    assert.throws(() => selectRunner({...refused, environment: {}}), error => error.code === 'runner-identity' || error.code === 'runner-kind');
  }
});

test('an external run records its own run id while staying a candidate', async t => {
  const workspace = workspaceFixture(t);
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'candidate',
    source: source(),
    environment: {},
    runner: selectRunner({
      kind: 'jenkins',
      runId: 'http://localhost:8080/job/composer-delivery/1/',
      runUrl: 'http://localhost:8080/job/composer-delivery/1/',
    }),
    execute: async () => {},
    verify: async () => assert.fail('candidate must not verify live'),
  });
  assert.equal(receipt.runner.kind, 'jenkins');
  assert.equal(receipt.runner.local, false);
  assert.equal(receipt.runner.runId, 'http://localhost:8080/job/composer-delivery/1/');
  assert.equal(receipt.state, 'passed');
  assert.equal(receipt.release.performed, false);
  assert.equal(receipt.verification.performed, false);
});

test('the default journey records a local runner with no external identity', async t => {
  const workspace = workspaceFixture(t);
  const receipt = await runDeliveryJourney({
    workspace,
    mode: 'local',
    source: source(),
    environment: {},
    execute: async () => {},
    verify: async () => assert.fail('local checks must not verify live'),
  });
  assert.equal(receipt.runner.kind, 'local');
  assert.equal(receipt.runner.local, true);
  assert.equal(receipt.runner.runId, null);
  assert.equal(receipt.runner.source, 'default');
});

test('the build artefact identity is deterministic and changes with the output', t => {
  const workspace = workspaceFixture(t);
  mkdirSync(join(workspace, outputDirectory, 'workers/default/assets'), {recursive: true});
  writeFileSync(join(workspace, outputDirectory, 'workers/default/assets', 'app.js'), 'console.log(1)\n');
  const first = readArtefactIdentity(workspace);
  assert.equal(first.path, outputDirectory);
  assert.ok(first.files >= 2);
  assert.match(first.digest, /^sha256:[a-f0-9]{64}$/);
  assert.deepEqual(readArtefactIdentity(workspace), first);
  writeFileSync(join(workspace, outputDirectory, 'workers/default/assets', 'app.js'), 'console.log(2)\n');
  const second = readArtefactIdentity(workspace);
  assert.notEqual(second.digest, first.digest);
  assert.equal(readArtefactIdentity(workspace, 'missing'), null);
});

test('candidate and release receipts record the artefact they actually built', async t => {
  const candidateWorkspace = workspaceFixture(t);
  const candidate = await runDeliveryJourney({
    workspace: candidateWorkspace,
    mode: 'candidate',
    source: source(),
    environment: {},
    execute: async () => {},
    verify: async () => assert.fail('candidate must not verify live'),
  });
  assert.ok(candidate.artefact);
  assert.deepEqual(candidate.candidate.artefact, candidate.artefact);
  assert.match(candidate.artefact.digest, /^sha256:[a-f0-9]{64}$/);

  const releaseWorkspace = workspaceFixture(t);
  const release = await runDeliveryJourney({
    workspace: releaseWorkspace,
    mode: 'release',
    source: source(),
    environment: {},
    execute: async () => {},
    verify: async () => {},
  });
  assert.equal(release.state, 'passed');
  assert.ok(release.artefact);
  assert.match(release.artefact.digest, /^sha256:[a-f0-9]{64}$/);
  assert.equal(release.candidate, null);
});

test('a bound release checks the reviewed preview output before starting deploy', async t => {
  const {workspace, receipt} = await passedCandidate(t);
  const output = join(workspace, outputDirectory);
  const refuse = async (candidate, code) => {
    let attempts = 0;
    const release = await runDeliveryJourney({
      workspace,
      mode: 'release',
      source: source(),
      environment: {},
      candidateReceipt: writeCandidate(workspace, 'review.json', candidate),
      execute: async () => attempts++,
      verify: async () => attempts++,
    });
    assert.equal(attempts, 0);
    assert.equal(release.release.attempted, false);
    assert.equal(release.state, 'refused');
    assert.equal(release.error.code, code);
  };
  const changed = 'sha256:' + 'c'.repeat(64);
  await refuse({...receipt, candidate: {...receipt.candidate, artefact: null}}, 'candidate-receipt-invalid');
  await refuse({...receipt, artefact: {...receipt.artefact, digest: changed}}, 'candidate-receipt-invalid');
  await refuse({...receipt, candidate: {...receipt.candidate, digest: changed}}, 'candidate-config-mismatch');
  writeFileSync(join(output, 'workers/default/main.js'), 'export default {};');
  await refuse(receipt, 'candidate-artefact-mismatch');
  rmSync(output, {recursive: true});
  await refuse(receipt, 'candidate-missing');
});
