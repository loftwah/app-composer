import assert from 'node:assert/strict';

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
for (const [engine, width] of [[chromium, 320], [webkit, 390], [chromium, 1366]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
      value: { async writeText(value) {
        if (window.denyWrite) throw new Error('Clipboard unavailable');
        window.copiedCheck = value;
      } },
    }));
    page.setDefaultTimeout(10000);
    await page.goto(new URL('/init', process.argv[2]).href, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#init-form:not([inert])');
    await page.fill('[name=title]', 'North coast');
    const original = await page.locator('#spec').textContent();
    const panel = page.locator('#workspace-sources');
    await panel.locator('summary').press('Enter');
    const choice = panel.locator('select');
    assert.equal(await choice.inputValue(), 'separate');
    assert.equal(await panel.locator('textarea:visible').count(), 0);
    const build = await (await page.request.get(new URL('/build.json', process.argv[2]).href)).json();
    for (const mode of ['same', 'mixed']) {
      await choice.selectOption(mode);
      const box = panel.locator('textarea:visible');
      const request = await box.inputValue();
      assert.equal(await panel.locator('a:visible').first().getAttribute('href'), 'https://spin.loftwah.com/');
      assert.equal(await panel.locator('a:visible').nth(1).getAttribute('href'), 'https://maestro.loftwah.com/top-nine');
      assert.ok(request.includes('src/miniapps/spin') && request.includes('src/miniapps/top-nine'));
      assert.match(request, new RegExp('node scripts/host-apps.mjs --commit ' + build.commit));
      assert.ok(request.includes('--local spin=. --local top-nine=.'));
      assert.equal(request.includes('--mixed'), mode === 'mixed');
      assert.equal(request.includes('--local dock-drop='), mode === 'mixed');
      assert.doesNotMatch(request, /--apply|--stage|North coast/);
      await panel.locator('button:visible').press('Enter');
      await panel.getByRole('status').filter({ hasText: 'copied' }).waitFor();
      assert.equal(await page.evaluate(() => window.copiedCheck), request);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    await page.evaluate(() => { window.denyWrite = true; });
    await panel.locator('button:visible').click();
    await panel.getByRole('status').filter({ hasText: 'Select and copy' }).waitFor();
    assert.ok(await page.evaluate(() => document.activeElement.selectionEnd > 0));
    if (process.env.REVIEW) {
      await panel.locator('summary').evaluate(el => el.scrollIntoView());
      await page.screenshot({ path: process.env.REVIEW + width + '.png' });
    }
    await choice.selectOption('separate');
    assert.equal(await page.inputValue('[name=title]'), 'North coast');
    assert.equal(await page.locator('#spec').textContent(), original);
    await page.goto(new URL('/init?profile=platform', process.argv[2]).href, { waitUntil: 'domcontentloaded' });
    assert.equal(await panel.count(), 0);
    console.log(width, 'default, exact sources, mixed, clipboard fallback, draft and team isolation passed');
  } finally { await browser.close(); }
}
