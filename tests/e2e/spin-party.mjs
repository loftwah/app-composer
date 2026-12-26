import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launchLayoutBrowser } from '../../scripts/lib/playwright.mjs';

const host = process.argv[2] ?? 'http://127.0.0.1:4567/spin';
const browser = await launchLayoutBrowser();
try {
  for (const width of [320, 390, 1366]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: width < 500,
      reducedMotion: width === 390 ? 'no-preference' : 'reduce',
      colorScheme: width === 320 ? 'light' : 'dark',
    });
    page.setDefaultTimeout(12500);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (/api\/spin|Sunbury|Classico/.test(request.url() + request.postData())) errors.push(request.url());
    });
    const at = (name) => page.locator('[data-order-' + name + ']');
    const press = async (name) => {
      const control = at(name);
      if (width < 500) await control.tap();
      else await control.press('Enter');
    };
    const check = async (label) => {
      assert(await at('party').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      if (process.env.EVIDENCE)
        await page.screenshot({
          path: process.env.EVIDENCE + '/' + browser.browserType().name() + width + label + '.png',
        });
    };
    await page.goto(host, { waitUntil: 'domcontentloaded' });
    await press('open');
    await at('list').fill('Sunbury\nsunbury');
    assert(await at('pass').isDisabled());
    const entries = ['Classico Pizzaiolo', 'Burgerooze', '100 Degree Momo', 'Squires Loft', 'Rice Scoop'];
    await at('list').fill(entries.join('\n'));
    await press('pass');
    await at('people').selectOption('3');
    await check('setup');
    await press('begin');
    const options = at('ballot').locator('button');
    for (let i = 0; i < 3; i++) {
      assert.deepEqual(await options.allTextContents(), entries);
      assert.equal(await at('ballot').locator('[aria-pressed=false]').count(), 0);
      await options.nth(i).click();
      await check('vote');
      await press('commit');
      assert.equal(await options.count(), 0);
      if (i < 2) {
        await check('handoff');
        await press('ready');
      }
    }
    await check('final');
    assert.deepEqual(await at('agreed').locator('li').allTextContents(), entries.slice(3));
    assert.equal(await page.evaluate(() => sessionStorage.getItem('spin-order-v1')), null);
    await press('use');
    await press('next');
    await at('results').locator('li').waitFor();
    await press('manage');
    const [download] = await Promise.all([page.waitForEvent('download'), press('backup')]);
    const data = await readFile(await download.path(), 'utf8');
    assert.deepEqual(JSON.parse(data).draw.entries, entries.slice(3));
    await press('file-close');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await press('open');
    await press('next');
    await at('results').locator('li').nth(1).waitFor();
    assert.deepEqual((await at('results').locator('li').allTextContents()).sort(), entries.slice(3).sort());
    await press('edit');
    // A new group can leave last time's picks out without changing the old draw.
    const previous = await page.evaluate(() => sessionStorage.getItem('spin-order-v1'));
    await press('skip');
    await at('skip').hover();
    assert.equal(
      await at('skip').evaluate((el) => getComputedStyle(el).backgroundColor),
      await at('single').evaluate((el) => getComputedStyle(el).backgroundColor),
    );
    assert(await at('pass').isDisabled());
    assert(await at('start').isDisabled());
    assert.match(await at('error').innerText(), /at least two/);
    const changed = ['RICE SCOOP', 'Sunbury', 'Squires Loft', 'Gisborne', 'Woodend'];
    await at('list').fill(changed.join('\n'));
    assert.equal(await at('skip').getAttribute('aria-pressed'), 'true');
    assert.match(await at('skipping').innerText(), /2 skipped · 3 left/);
    assert.equal(await at('limit').locator('option').count(), 3);
    await press('skip');
    assert.equal(await at('limit').locator('option').count(), 5);
    assert.equal(await at('list').inputValue(), changed.join('\n'));
    await press('skip');
    await press('pass');
    await at('people').selectOption('2');
    await press('begin');
    assert.deepEqual(await options.allTextContents(), ['Sunbury', 'Gisborne', 'Woodend']);
    await press('commit');
    await press('ready');
    await press('commit');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('spin-order-v1')), previous);
    await press('revise');
    await press('split');
    assert(await at('skip').isHidden());
    await press('single');
    assert.equal(await at('skip').getAttribute('aria-pressed'), 'false');
    const large = Array.from({ length: 160 }, (_, i) => 'Workshop ' + i + ' ' + 'x'.repeat(40));
    await at('list').fill(large.join('\n'));
    await press('pass');
    await at('people').selectOption('2');
    await press('begin');
    await press('none');
    await at('filter').fill('Missing');
    assert(await at('every').isDisabled());
    await at('filter').fill('Workshop 159');
    assert.equal(await at('ballot').locator('button:visible').count(), 1);
    await press('every');
    assert.equal(await at('filter').inputValue(), '');
    await options.last().scrollIntoViewIfNeeded();
    await check('large');
    assert(await options.evaluateAll((rows) => rows.every((el) => el.scrollHeight <= el.clientHeight + 1)));
    await at('filter').fill('Workshop 159');
    await press('commit');
    await press('ready');
    assert.equal(await at('filter').inputValue(), '');
    assert.equal(await at('ballot').locator('button:visible').count(), 160);
    await press('commit');
    assert.equal(await at('agreed').innerText(), large.at(-1));
    assert(await at('use').isHidden());
    await press('again');
    await press('begin');
    await press('none');
    await press('commit');
    await press('ready');
    await press('commit');
    assert(await at('use').isHidden());
    assert.equal(await at('agreed').innerText(), '');
    await press('revise');
    await press('back');
    assert.deepEqual((await at('results').locator('li').allTextContents()).sort(), entries.slice(3).sort());
    assert.deepEqual(errors, []);
    console.log(
      browser.browserType().name(),
      width,
      'group of 3, 2 picks, 160 choices, single and empty intersections, original draw recovered',
    );
    await page.close();
  }
} finally {
  await browser.close();
}
