import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launchLayoutBrowser } from '../scripts/lib/playwright.mjs';
import { boardExamples, boardFragment, readBoardFile } from '../src/lib/noticeboard.mjs';

const source = JSON.parse(readFileSync(process.argv[2], 'utf8'));
assert.match(source.url, /^http:\/\/localhost:\d+\//);
const path = '/noticeboard' + boardFragment(boardExamples.market);
const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport:{ width, height:850 } });
    const response = await page.goto(source.url, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    const link = page.getByRole('link', { name:'Open market checklist', exact:true });
    assert.equal(await link.getAttribute('href'), 'https://maestro.loftwah.com' + path);
    await link.click();
    await page.getByRole('heading', { name: boardExamples.market.title }).waitFor();
    const download = page.waitForEvent('download');
    await page.locator('[data-board-save]').click();
    const html = readFileSync(await (await download).path(), 'utf8');
    assert.deepEqual(readBoardFile(html), boardExamples.market);
    await page.locator('[data-board-remix]').click();
    await page.waitForFunction(title => Array.from(document.querySelectorAll('input')).some(input => input.value === title), boardExamples.market.title);
    await page.goto(source.url, { waitUntil: 'domcontentloaded' });
    assert.equal(await link.getAttribute('href'), 'https://maestro.loftwah.com' + path);
    console.log(JSON.stringify({width, wp:source.wp, chromium:browser.version(), htmlBytes:Buffer.byteLength(html), sourceLinkIntact:true}));
    await page.close();
  }
} finally { await browser.close(); }
