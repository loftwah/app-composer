import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createServer, get} from 'node:http';
import {Readable} from 'node:stream';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {pathToFileURL} from 'node:url';
import {packageGetReady} from '../scripts/package-get-ready.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const operation = 'deploy-reference';

test('Get Ready detects a broken release and restores the previous standalone recipe', {timeout: 60000}, async t => {
  const root = mkdtempSync(join(tmpdir(), 'hello-canary-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const pack = (name, options = {}) => {
    const destination = join(root, name);
    const metadata = packageGetReady({destination, destinationBoundary:root, ...options});
    return {archive: join(destination, 'get-ready-core.tgz'), sha256:metadata.sha256};
  };
  const install = (release, name) => {
    assert.equal(hash(readFileSync(release.archive)), release.sha256);
    const dir = join(root, name);
    mkdirSync(dir);
    execFileSync('tar', ['-xzf', release.archive, '-C', dir], {timeout:5000});
    return join(dir, 'package');
  };
  const baseline = pack('original');
  const original = install(baseline, 'baseline');
  const entry = join(root, 'index.html');
  const hello = {title:'Hello canary', intro:'Current introduction'};
  const publish = intro => writeFileSync(entry,
    '<html><body><main id="main"><section class="hello"><div><h1>Hello canary</h1>' +
    '<p class="lede">' + intro + '</p></div></section></main></body></html>');
  let reads = 0;
  const server = createServer((req, res) => {
    if (req.method !== 'GET' || req.url !== '/' || ++reads > 5) {
      res.writeHead(400).end();
      return;
    }
    res.writeHead(200, {'content-type':'text/html'}).end(readFileSync(entry));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'https://hello.example.test';
  const request = (url, init) => {
    assert.equal(url, origin + '/');
    assert.equal(init.redirect, 'manual');
    return new Promise((resolve, reject) => {
      get({hostname:'127.0.0.1', port:server.address().port, agent:false, signal:init.signal}, response => {
        resolve(new Response(Readable.toWeb(response), {
          status:response.statusCode, headers:response.headers,
        }));
      }).on('error',reject);
    });
  };
  const context = {
    workspace:root, repo:'fixture/hello', source:'a'.repeat(40), dirty:false,
    target:{origin, repo:'fixture/hello'}, account:'b'.repeat(32), worker:'fictional-hello',
  };
  const upload = {
    url:origin, repository:context.repo, commit:context.source, account:context.account,
    worker:context.worker, version:'78687861-1b3d-4274-a378-350b7501b8c6',
  };
  let uploads = 0;
  async function run(dir, {previous, stale = false} = {}) {
    const core = await import(pathToFileURL(join(dir, 'index.mjs')));
    const {verifyHelloPage} = await import(pathToFileURL(join(dir, 'local.mjs')));
    const adapter = {
      checks:core.recipe.checks.map(id => ({id, label:id, action:'Check the fixture.', async verify() {
        if (id !== 'https') return {checked:true};
        await verifyHelloPage(context, hello, request);
        return {...upload, domain:{worker:context.worker}};
      }})),
      async deployReference(_, {recordUploadStart, recordUpload}) {
        await recordUploadStart();
        assert.ok(++uploads <= 3);
        publish(stale ? 'Previous introduction' : hello.intro);
        await recordUpload(upload);
        return upload;
      },
      async confirmReportedReference(saved) {
        assert.equal(saved.evidence.version, upload.version);
      },
    };
    const result = await core.runReadinessSession(core.createReadinessSession(context, previous),
      adapter, () => {}, previous ? {} : {operation});
    const report = core.readinessReport(result);
    for (const privateValue of [root, upload.account, upload.version, upload.repository, upload.worker, origin])
      assert.equal(JSON.stringify(report).includes(privateValue), false);
    assert.equal(core.inspectReadinessReport(report).inspection.ready, result.state === 'verified');
    return result;
  }

  assert.equal((await run(original)).state, 'verified');
  const failed = await run(original, {stale:true});
  assert.equal(failed.state, 'failed');
  assert.equal(failed.checks.https.issue.code, 'source');
  assert.equal(failed.pendingRelease.evidence.version, upload.version);
  assert.equal(failed.expiresAt, null);
  assert.equal(failed.verifiedRelease, undefined);
  publish(hello.intro);
  const recovered = await run(original, {previous:JSON.parse(JSON.stringify(failed))});
  assert.equal(recovered.state, 'verified');
  assert.equal(recovered.releaseRecoveredThisRun, true);
  assert.equal(uploads, 2);

  const staged = install(baseline, 'staged');
  const recipePath = join(staged, 'inspect.mjs');
  const source = readFileSync(recipePath, 'utf8');
  const candidate = source.replace(/('deploy-reference'\s*:\s*\{\s*before:\s*)'https'/,
    "$1'cloudflare'");
  assert.notEqual(candidate, source);
  writeFileSync(recipePath, candidate);
  const broken = pack('candidate', {directory:staged, sourceBoundary:root});
  assert.notEqual(broken.sha256, baseline.sha256);
  const rejected = await run(install(broken, 'trial'));
  assert.equal(rejected.checks.https.state, 'verified');
  assert.equal(rejected.operation.state, 'blocked');
  assert.equal(rejected.state, 'action_required');
  assert.equal(uploads, 2);
  const restored = await run(install(baseline, 'restored'));
  assert.equal(restored.operation.state, 'performed');
  assert.equal(restored.state, 'verified');
  assert.equal(uploads, 3);
  assert.equal(reads, 5);
  t.diagnostic(JSON.stringify({scope:'loopback', baseline:baseline.sha256, rejected:broken.sha256,
    simulatedUploads:uploads, reads, stalePage:failed.checks.https.issue.code, readOnlyRecovery:recovered.state,
    prematureDeployment:rejected.operation.state, rollback:restored.state}));
});
