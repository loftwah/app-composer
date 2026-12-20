import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { boardExamples, boardHtml } from '../../../src/lib/noticeboard.mjs';
import { noticeboardDeployment } from '../../../src/lib/noticeboard-deployment.mjs';
import { unzip } from '../../../lib/launch-kit/archive.mjs';
import { launchLayoutBrowser } from '../../../scripts/lib/playwright.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
const drafts = [boardExamples.release, { ...boardExamples.release, title: 'Release night at six' }];
const pages = drafts.map(draft => Buffer.from(boardHtml(draft, '')));
const elapsed = start => Math.round((performance.now() - start) * 10) / 10;
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const browser = await launchLayoutBrowser();

async function trial(method, stale) {
  const dir = mkdtempSync(join(tmpdir(), 'board-release-'));
  const site = join(dir, 'site');
  const html = join(dir, 'index.html');
  const output = join(site, 'index.html');
  const reads = [];
  const events = [];
  let release;
  const server = createServer((req, res) => {
    const body = req.url === '/index.html' ? release : null;
    res.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
    if (body) reads.push({ status: res.statusCode, bytes: body.length, digest: digest(body) });
    res.end(body);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let external = 0;
  await page.route('**/*', route => {
    if (route.request().url() === url) return route.continue();
    external++;
    return route.abort();
  });
  const start = performance.now();
  const event = (action, detail) => events.push({ ms: elapsed(start), action, detail });
  function stage(i) {
    writeFileSync(html, pages[i]);
    mkdirSync(site, { recursive: true });
    if (method === 'kit') {
      const result = spawnSync(process.execPath, [join(dir, 'prepare.mjs')], { cwd: dir, encoding: 'utf8' });
      if (result.status !== 0) {
        assert.match(result.stderr, /must contain only a regular index.html/);
        return 'prepare';
      }
    } else {
      if (method === 'inventory' && readdirSync(site).some(name => name !== 'index.html')) return 'inventory';
      copyFileSync(html, output);
    }
    // The same independent release check for all three arms.
    if (readdirSync(site).join() !== 'index.html') return 'review';
    assert.deepEqual(readFileSync(output), pages[i]);
    return 'ready';
  }
  async function deploy(i) {
    const state = stage(i);
    event('stage', state);
    if (state !== 'ready') {
      renameSync(site, join(dir, 'retained'));
      const retry = stage(i);
      event('retry', retry);
      assert.equal(retry, 'ready');
    }
    release = readFileSync(output);
    event('deploy', digest(release));
    const response = await page.goto(url);
    assert.equal(response.status(), 200);
    assert.equal(await page.locator('h1').innerText(), drafts[i].title);
    const boxes = page.getByRole('checkbox');
    assert.equal(await boxes.count(), 3);
    await boxes.first().check();
    assert.ok(await boxes.first().isChecked());
    event('user-check', drafts[i].title);
  }
  try {
    if (method === 'kit') {
      const files = unzip(noticeboardDeployment(drafts[0], ''));
      assert.deepEqual(Buffer.from(files.get('index.html')), pages[0]);
      writeFileSync(join(dir, 'prepare.mjs'), files.get('prepare.mjs'));
    }
    await deploy(0);
    writeFileSync(html, pages[1]);
    event('interrupt', 'Check the original while the next release waits');
    if (stale) writeFileSync(join(site, 'review.txt'), 'Fictional. Keep outside the release.');
    assert.equal(digest(await (await fetch(url)).text()), digest(pages[0]));
    event('resume', digest(readFileSync(html)));
    await deploy(1);
    const fault = performance.now();
    release = Buffer.from(boardHtml(boardExamples.games, ""));
    const staleRead = await fetch(url);
    assert.equal(staleRead.status, 200);
    assert.notEqual(digest(await staleRead.text()), digest(pages[1]));
    event('identity-mismatch', staleRead.status);
    await deploy(0);
    const recoveryMs = elapsed(fault);
    await deploy(1);
    if (stale) assert.ok(readFileSync(join(dir, 'retained/review.txt'), 'utf8').includes('Fictional'));
    assert.equal(external, 0);
    assert.equal(digest(release), digest(pages[1]));
    return {
      method, stale, events, reads, recoveryMs, elapsedMs: elapsed(start),
      external, servedBytes: reads.reduce((sum, read) => sum + read.bytes, 0),
      manualInterventions: 0, approvals: 0, externalSpend: 0,
      unresolved: ['content-signoff', 'public-release-authority'],
    };
  } finally {
    await page.close();
    server.close();
    await once(server, 'close');
    rmSync(dir, { recursive: true, force: true });
  }
}

try {
  const runs = [];
  const methods = ['copy', 'inventory', 'kit'];
  for (const stale of [false, true]) {
    for (const method of [...methods, ...methods.toReversed()]) runs.push(await trial(method, stale));
  }
  console.log(JSON.stringify({ source, node: process.version, browser: browser.version(), runs }, null, 2));
} finally {
  await browser.close();
}
