import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launchLayoutBrowser } from '../../scripts/lib/playwright.mjs';
const host = process.argv[2] ?? 'http://127.0.0.1:4567/spin';
const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 320, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      isMobile: width < 500,
      reducedMotion: width === 390 ? 'no-preference' : 'reduce',
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (request) => {
      if (request.url().includes('/api/spin') || request.url().includes('Blueberry'))
        errors.push(request.url());
    });
    await page.addInitScript(() => localStorage.setItem('composer-spin-sound', 'off'));
    const at = (name) => page.locator('[data-order-' + name + ']');
    const press = (name) => at(name)[width < 500 ? 'tap' : 'click']();
    const fits = async () =>
      assert(
        await page
          .locator('[data-order]')
          .evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1,
          ),
      );
    await page.goto(host + (width === 320 ? '?display=slots' : ''), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-spin-now]:enabled');
    await press('open');
    await fits();
    assert((await at('list').inputValue()).includes('\n'));
    await at('list').fill('Blueberry\nblueberry');
    assert(await at('start').isDisabled());
    const roster = ['Blueberry', 'Cherry', 'Kiwi', 'Plum', 'Pear'];
    await at('list').fill(roster.join('\n'));
    await at('limit').selectOption('3');
    await press('start');
    assert.equal(await at('view').textContent(), width === 320 ? 'Show wheel' : 'Show slots');
    await press('next');
    await press('close');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-spin-now]:enabled');
    await press('open');
    assert.equal(await at('results').locator('li').count(), 1);
    await press('view');
    await press('next');
    await at('results').locator('li').nth(1).waitFor();
    await press('next');
    await at('results').locator('li').nth(2).waitFor();
    assert(await at('next').isHidden());
    await fits();
    const picks = await at('results').locator('li').allTextContents();
    const pool = await at('pool').locator('li').allTextContents();
    assert.deepEqual([...picks, ...pool].sort(), roster.slice().sort());
    const [download] = await Promise.all([page.waitForEvent('download'), press('save')]);
    const expected = picks.map((s, i) => i + 1 + '. ' + s).join('\n');
    assert.equal(await readFile(await download.path(), 'utf8'), expected);
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await press('copy');
    assert.equal(await at('fallback').inputValue(), expected);
    await press('edit');
    await press('back');
    assert.deepEqual(await at('results').locator('li').allTextContents(), picks);
    await press('edit');
    await at('limit').selectOption('all');
    await press('start');
    await press('all');
    await at('results').locator('li').nth(4).waitFor();
    assert.deepEqual((await at('results').locator('li').allTextContents()).sort(), roster.sort());
    assert.deepEqual(errors, []);
    console.log(width, 'wheel/slots, shortlist, resume, export, clipboard fallback and full draw passed');
    await page.close();
  }
} finally {
  await browser.close();
}
