import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { launchLayoutBrowser } from '../../scripts/lib/playwright.mjs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const original = '7c00aff209d2395ad2e56168dfcdb5ea24c70ead';
const fixed = '337452e7790447ddc488c66c2d81a5f5246db313';
const baselineScript = join(process.argv[2], 'tests/workshop-play.browser.mjs');
const source = execFileSync('git', ['show', original + ':tests/workshop-play.browser.mjs']);
if (!source.equals(readFileSync(baselineScript))) throw Error('Original review script required');
const out = {
  id: 'DELIVERY-CAPACITY-01',
  started: new Date().toISOString(),
  node: process.version,
  baselineHash: createHash('sha256').update(source).digest('hex'),
  attempts: [],
};
async function independent(base) {
  const browser = await launchLayoutBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 740 } });
    page.setDefaultTimeout(12000);
    await page.goto(base + '/play/five-minute-startup?v1=3', { waitUntil: 'domcontentloaded' });
    const title = 'Late shift book swap';
    await page.locator('input[name=title]').fill(title);
    await page.click('.press form button');
    await page.waitForSelector('#brief');
    await page.reload({ waitUntil: 'load' });
    const titleAfter = await page.inputValue('input[name=title]');
    const preview =
      (await page.isVisible('#brief')) && (await page.textContent('#brief pre')).includes(title);
    await page.goto(base + '/play/million-question?v1=3', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#idea:not(:empty)');
    await page.click('[data-mode=time]');
    await page.locator('.track button:last-child').first().focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('Enter');
    await page.waitForSelector('#result');
    const focus = await page.evaluate(() => ({
      tag: document.activeElement.tagName,
      description: document.activeElement.getAttribute('aria-describedby'),
    }));
    return {
      browser: browser.version(),
      titleAfter,
      preview,
      focus,
      draft: preview && title === titleAfter,
      keyboard: focus.tag === 'H2' && focus.description === 'lesson receipt',
    };
  } finally {
    await browser.close();
  }
}
try {
  for (const [port, revision, order] of [
    [4592, original, 'AB'],
    [4593, fixed, 'BA'],
  ]) {
    const base = 'http://127.0.0.1:' + port;
    if ((await (await fetch(base + '/build.json')).json()).commit !== revision)
      throw Error('Mismatched build');
    for (const arm of order) {
      const row = { revision, arm, start: new Date().toISOString(), status: 'blocked' };
      out.attempts.push(row);
      const start = performance.now();
      try {
        row.normal = execFileSync(process.execPath, [baselineScript, base], {
          timeout: 120000,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        })
          .trim()
          .split('\n');
        row.normalMs = Math.round(performance.now() - start);
        row.probe = await independent(base);
        row.totalMs = Math.round(performance.now() - start);
        row.accepted = arm === 'A' || (row.probe.draft && row.probe.keyboard);
        row.status = 'scored';
      } catch (e) {
        row.error = (e.stderr?.toString() || e.message)
          .split('\n')
          .filter((l) => l.includes('Error') || l.includes('Timeout'))
          .map((l) => l.replaceAll(process.argv[2], '<baseline>'))
          .slice(0, 3);
        row.totalMs = Math.round(performance.now() - start);
        process.exitCode = 1;
      }
      console.error(revision.slice(0, 8), arm, row.status, row.totalMs, row.error ?? '');
    }
  }
} finally {
  console.log(JSON.stringify(out, null, 2));
}
