#!/usr/bin/env node
// Browser performance probe for Spin's quick pads.
// Usage: PLAYWRIGHT_MODULE=... node tools/spin-audio/perf.mjs --out tools/spin-audio/perf-baseline.json [--host http://127.0.0.1:4321]
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const host = arg('--host') ?? 'http://127.0.0.1:4321';
const out = arg('--out') ?? 'tools/spin-audio/perf.json';
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function run(engine, viewport) {
  const browser = await pw[engine].launch({
    ...(engine === 'chromium' ? { channel: 'chrome' } : {}),
    headless: true,
  });
  try {
    const context = await browser.newContext({
      viewport,
      hasTouch: viewport.width < 500,
      isMobile: viewport.width < 500,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const requests = [];
    page.on('response', async (res) => {
      const url = res.url();
      if (!url.includes('/spin-brand/sounds/')) return;
      let bytes = 0;
      try {
        bytes = (await res.body()).byteLength;
      } catch {}
      requests.push({ url: url.split('/').pop(), status: res.status(), bytes });
    });
    await page.addInitScript(() => {
      window.__starts = [];
      const proto = AudioBufferSourceNode.prototype;
      const start = proto.start;
      proto.start = function (...a) {
        window.__starts.push({
          at: performance.now(),
          duration: this.buffer?.duration ?? 0,
          when: a[0] ?? 0,
          offset: a[1] ?? 0,
        });
        return start.apply(this, a);
      };
      window.__mark = 0;
    });
    const t0 = Date.now();
    await page.goto(host + '/spin', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-pad]:visible').first().waitFor();
    const domMs = Date.now() - t0;
    const pad = page.locator('[data-pad]:visible').first();
    await pad.waitFor();
    const beforeFirst = requests.length;
    const startAt = await page.evaluate(() => performance.now());
    await pad.click();
    await page.waitForFunction(() => window.__starts.length >= 1, null, { timeout: 10000 });
    const firstStart = await page.evaluate(() => window.__starts[0]);
    const firstSoundMs = +(firstStart.at - startAt).toFixed(1);
    const requestsAfterFirst = requests.length;
    const bytesAfterFirst = requests.reduce((s, r) => s + r.bytes, 0);

    async function switchBank(name) {
      const picker = page.locator('[data-console] [data-bank-picker]');
      const n = await page.evaluate(() => window.__starts.length);
      const r0 = requests.length;
      const t = await page.evaluate(() => performance.now());
      await picker.selectOption(name);
      await page.locator('[data-pad]:visible').first().click();
      await page.waitForFunction((count) => window.__starts.length > count, n, { timeout: 10000 });
      const s = await page.evaluate((i) => window.__starts[i], n);
      const newRequests = requests.length - r0;
      const newBytes = requests.slice(r0).reduce((sum, r) => sum + r.bytes, 0);
      return { bank: name, readyMs: +(s.at - t).toFixed(1), newRequests, newBytes };
    }
    const switches = [];
    switches.push(await switchBank('Jungle'));
    switches.push(await switchBank('Acid House'));
    switches.push(await switchBank('Jazz Club'));
    switches.push(await switchBank('Night Bus'));

    // Rapid double-trigger sample; count scheduled sources and wall time.
    const n = await page.evaluate(() => window.__starts.length);
    const rapidAt = await page.evaluate(() => performance.now());
    for (let i = 0; i < 12; i++) await page.keyboard.press('a');
    await page.waitForFunction((count) => window.__starts.length >= count + 12, n, { timeout: 10000 });
    const rapidMs = +(await page.evaluate((i) => window.__starts[i].at, n) - rapidAt).toFixed(1);

    // Beat loop start while the selected kit is Night Bus.
    const nBeat = await page.evaluate(() => window.__starts.length);
    const beatAt = await page.evaluate(() => performance.now());
    await page.locator('[data-console] [data-beat]').click();
    await page.waitForFunction((count) => window.__starts.length > count, nBeat, { timeout: 10000 });
    const beatStart = await page.evaluate((i) => window.__starts[i], nBeat);
    const beatMs = +(beatStart.at - beatAt).toFixed(1);
    const totalBytes = requests.reduce((s, r) => s + r.bytes, 0);
    const failed = requests.filter((r) => r.status >= 400).length;
    return {
      engine,
      viewport,
      domMs,
      firstSoundMs,
      firstSoundScheduledAt: +firstStart.at.toFixed(1),
      requestsBeforeFirst: beforeFirst,
      requestsAfterFirst,
      bytesAfterFirst,
      switchBank: switches,
      rapidTriggerMs: rapidMs,
      beatMs,
      requestsTotal: requests.length,
      uniqueRequests: new Set(requests.map((r) => r.url)).size,
      bytesTotal: totalBytes,
      failedRequests: failed,
      errors,
    };
  } finally {
    await browser.close();
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  host,
  runs: [
    await run('chromium', { width: 1280, height: 800 }),
    await run('chromium', { width: 390, height: 844 }),
  ],
};
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
for (const r of report.runs) {
  console.log(
    `${r.engine} ${r.viewport.width}px: dom ${r.domMs}ms, first sound ${r.firstSoundMs}ms ` +
      `(${r.requestsAfterFirst} requests / ${r.bytesAfterFirst}B before sound), switches ` +
      r.switchBank.map((s) => `${s.bank} ${s.readyMs}ms`).join(', ') +
      `, rapid ${r.rapidTriggerMs}ms, beat ${r.beatMs}ms, total ${r.uniqueRequests} files / ${r.bytesTotal}B, errors ${r.errors.length}`,
  );
}
