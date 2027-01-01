import { launchLayoutBrowser } from '../scripts/lib/playwright.mjs';
import { readFileSync } from 'node:fs';
import { unzip } from '../lib/launch-kit/archive.mjs';
import { boardExamples, readBoardFile } from '../src/lib/noticeboard.mjs';
import assert from 'node:assert/strict';

const origin = process.argv[2] || 'http://127.0.0.1:4321';
const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: {width, height: 850} });
    page.setDefaultTimeout(30000);
    await page.goto(origin + '/share/noticeboard-release', { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('h1').innerText(), 'The wrong page returned 200.');
    await page.locator('.noticeboard-app input').first().check();
    assert.ok(await page.locator('.noticeboard-app input').first().isChecked());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({path:'/tmp/ac1444-' + width + '.png', fullPage:true});
    async function download(name) {
      const file = page.waitForEvent('download');
      await page.locator('a[download="' + name + '"]').click();
      return readFileSync(await (await file).path());
    }
    const html = await download('release-night.html');
    const archive = unzip(await download('release-night.zip'));
    assert.deepEqual(html, Buffer.from(archive.get('index.html')));
    assert.deepEqual(readBoardFile(html.toString()), { ...boardExamples.release, title: 'Release night at six' });
    await page.locator('[data-edit-release]').click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('input')).some(input => input.value === 'Release night at six'));
    const editor = page.locator('[data-board-starter]');
    const title = editor.locator('[name=title]');
    const example = editor.locator('[name=example]');
    const selected = example.locator('option:checked');
    const slot = await example.inputValue();
    assert.match(slot, /^shared-/);
    async function compare() {
      const controls = editor.locator('[data-board-compare-controls]');
      if (!await controls.evaluate(el => el.open)) await controls.locator('summary').press('Enter');
      await controls.locator('[data-board-compare-action]').press('Enter');
    }
    await compare();
    await title.fill('Second edition');
    async function checkCopy(expected) {
      await title.waitFor();
      assert.equal(await example.inputValue(), slot);
      assert.equal(await title.inputValue(), expected);
      assert.equal(await selected.innerText(), expected);
    }
    await checkCopy('Second edition');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await checkCopy('Second edition');
    await compare();
    await checkCopy('Release night at six');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await checkCopy('Release night at six');
    await example.selectOption('market');
    const named = await selected.innerText();
    await title.fill('Edited market');
    assert.equal(await selected.innerText(), named);
    console.log(width, html.length, Array.from(archive.keys()), 'Exact bytes, checkbox and editable copy passed.');
    await page.close();
  }
} finally { await browser.close(); }
