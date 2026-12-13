import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
const url = process.argv[2] ?? 'https://spin.loftwah.com/';
try {
  await Promise.all([320, 390, 820, 1366].map(async width => {
    const page = await browser.newPage({ viewport: { width, height: width === 320 ? 640 : 844 },
      reducedMotion: width === 390 ? 'no-preference' : 'reduce', hasTouch: width < 800 });
    page.setDefaultTimeout(9000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const find = key => page.locator('[data-' + key + ']');
    const fit = async () => assert.equal(await page.evaluate(() =>
      [...document.querySelectorAll('html,dialog[open]')].every(item => item.scrollWidth <= item.clientWidth + 1)), true, String(width));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-spin-now]:enabled');
    await fit();
    if (width === 390 || width === 820) await page.click('#theme-toggle');
    assert.equal(await find('quick-chains').isVisible(), true);
    await page.click('.site-menu summary');
    await fit();
    await page.keyboard.press('Escape');
    await find('edit-choices').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-wheel-editor][open]');
    await fit();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement.hasAttribute('data-edit-choices'));
    await find('new-wheel').click();
    await page.fill('[name=question]', 'Who goes first?');
    await page.fill('[name=entry]', 'Taylor');
    await page.press('[name=entry]', 'Enter');
    await page.fill('[name=entry]', 'Alex');
    await find('editor-done').click();
    assert.equal(await find('spin-heading').textContent(), 'Who goes first?');
    assert.equal(await find('spin-now').isEnabled(), true);
    await find('share').click();
    await fit();
    const link = new URL(await find('share-url').inputValue());
    assert.deepEqual(JSON.parse(new URLSearchParams(link.hash.slice(1)).get('wheel')).entries, ['Taylor', 'Alex']);
    await page.keyboard.press('Escape');
    await find('expand').click();
    await find('collapse').click();
    await page.goto(url + '?example=moss-workshop', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-stage-replay]:enabled');
    await fit();
    await find('share').click();
    await page.waitForSelector('[data-save-image]:enabled');
    await fit();
    await page.getByRole('button', { name: 'Close sharing' }).click();
    await find('stage-replay').click();
    await page.waitForSelector('[data-stage-replay]:enabled');
    assert.match(await find('result').textContent(), /Fern/);
    assert.deepEqual(errors, []);
    console.log(width, 'menu, editor, keyboard return, draft link, fullscreen, result image and replay passed');
  }));
} finally {
  await browser.close();
}
