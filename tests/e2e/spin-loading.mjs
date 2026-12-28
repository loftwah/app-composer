import assert from 'node:assert/strict';
import { sounds } from '../../src/lib/spin-sounds.mjs';
const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
const host = process.argv[2] ?? 'http://127.0.0.1:4378/spin';
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const requests = new Set();
  const errors = [];
  page.on('request', request => requests.add(new URL(request.url()).pathname));
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(host);
  await page.locator('[data-spin-now]:enabled').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const covers = page.locator('[data-pack-link] img');
  const urls = await covers.evaluateAll(nodes => nodes.map(img => new URL(img.dataset.cover, location.href).pathname));
  assert.ok(urls.length > 8);
  assert.ok(!urls.some(url => requests.has(url)), 'offscreen artwork stays out of the initial load');
  assert.ok(![...requests].some(path => path.endsWith('.mp3') || path.endsWith('loftwahfm.webp')));
  assert.equal(await page.locator('[data-win-choice] option').count(), 2);
  const install = page.locator('[data-spin-install]');
  if (await install.isVisible()) assert.equal(await install.evaluate(el => getComputedStyle(el).color), 'rgb(32, 22, 46)');
  await covers.first().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('[data-pack-link] img').naturalWidth > 0);
  await page.locator('[data-shelf="1"]').click();
  await page.waitForFunction(() => document.querySelector('[data-shelf-row="1"] img').naturalWidth > 0);
  await page.locator('[data-console] [data-win-choice]').focus();
  assert.equal(await page.locator('[data-console] [data-win-choice] option').count(), sounds.length + 1);
  await page.locator('[data-console] [data-open-deck]').click();
  const credits = page.locator('[data-sample-credits] a');
  assert.equal(await credits.count(), 0);
  await page.locator('[data-sound-help] summary').click();
  await credits.first().waitFor();
  assert.deepEqual(await credits.evaluateAll(nodes => nodes.map(a => a.getAttribute('href'))),
    sounds.filter(pad => pad.url).flatMap(pad => (pad.credits?.length ? pad.credits : [pad]).map(credit => credit.url)));
  assert.deepEqual(errors, []);
  console.log('Initial requests, deferred artwork, sound menus, install contrast and full credits passed');
} finally {
  await browser.close();
}
