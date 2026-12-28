import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
try {
  for (const [path, anchor] of [['manage', 'next-steps'], ['guide', 'operations'], ['story', 'story-composer']]) {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true});
    page.setDefaultTimeout(10000);
    await page.goto(new URL('/' + path, process.argv[2] ?? 'https://composer.loftwah.com/').href);
    const start = page.url();
    const menu = page.locator('.site-menu summary');
    const select = page.locator('#page-section');
    await menu.tap();
    await select.waitFor();
    const index = await select.locator('option').count() - 1;
    await select.selectOption({index});
    await page.locator('.section-picker button').tap();
    assert.equal(page.url(), start + '#' + anchor);
    assert(await page.evaluate(() => document.activeElement.matches('#main h2')));
    await page.goBack();
    assert.equal(page.url(), start);
    await page.goForward();
    await page.reload();
    const target = page.locator('#' + anchor);
    await page.waitForFunction(id => {
      const rect = document.getElementById(id).getBoundingClientRect();
      return rect.bottom > 0 && rect.top < innerHeight;
    }, anchor);
    assert(await target.isVisible());
    await menu.tap();
    await select.waitFor();
    assert.equal(await select.inputValue(), String(index));
    await page.close();
    console.log(path, anchor, 'jump, Back, Forward, reload and selected section passed');
  }
} finally {
  await browser.close();
}
