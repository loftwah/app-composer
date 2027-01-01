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
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }));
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
    await press('edit');
    await press('split');
    await at('names').fill('Day\nDAY');
    assert(await at('start').isDisabled());
    await press('pairs');
    assert.equal(await at('names').inputValue(), 'Team 1\nTeam 2');
    await at('names').fill('East\nWest');
    await fits();
    await press('start');
    await press('all');
    await at('groups').locator('li').nth(4).waitFor();
    await fits();
    const groups = at('groups').locator('div');
    assert.equal(await groups.nth(0).locator('li').count(), 3);
    assert.equal(await groups.nth(1).locator('li').count(), 2);
    assert.deepEqual((await at('groups').locator('li').allTextContents()).sort(), roster);
    await press('close');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-spin-now]:enabled');
    await press('open');
    assert.deepEqual((await at('groups').locator('li').allTextContents()).sort(), roster);
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }));
    await press('copy');
    assert.match(await at('fallback').inputValue(), /^East\n(?:• .+\n){3}\nWest\n• .+\n• .+$/);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => new Promise((_, reject) => { window.denyCopy = reject; }) },
      });
    });
    await press('copy');
    await press('edit');
    page.once('dialog', (dialog) => dialog.accept());
    await press('forget');
    await page.evaluate(() => window.denyCopy(new Error('Clipboard denied')));
    assert.equal(await at('fallback').inputValue(), '');
    assert.equal(await at('list').inputValue(), '');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('spin-order-v1')), null);
    assert.deepEqual(errors, []);
    console.log(
      width,
      'wheel/slots, shortlist, resume, export, clipboard fallback, full draw, teams and deletion passed',
    );
    await page.close();
  }
} finally {
  await browser.close();
}
