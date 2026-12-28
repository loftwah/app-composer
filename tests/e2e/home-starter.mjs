import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
try {
  await Promise.all([320, 390, 430, 768, 1024, 1440].map(async width => {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 768 });
    page.setDefaultTimeout(9000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        async writeText(value) {
          if (window.denyCopy) throw new Error('Clipboard unavailable');
          window.lastCopy = value;
        },
      } });
    });
    await page.goto(process.argv[2] ?? 'https://maestro.loftwah.com/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-home-starter-copy]:visible');
    await page.evaluate(() => document.fonts.ready);
    const prompt = page.locator('[data-home-starter-text]');
    const copy = page.locator('[data-home-starter-copy]');
    const reset = page.locator('[data-home-starter-reset]');
    const initialCopy = await copy.boundingBox();
    if (width < 761) assert(initialCopy.y + initialCopy.height <= 844, 'Copy fits the first phone screen');
    const original = await prompt.inputValue();
    const examples = page.locator('[data-example-prompt]');
    await examples.first().focus();
    for (const [key, index] of [['ArrowLeft', 2], ['ArrowRight', 0], ['ArrowRight', 1], ['End', 2], ['Home', 0]]) {
      await page.keyboard.press(key);
      assert(await examples.nth(index).evaluate(el => el === document.activeElement && el.getAttribute('aria-pressed') === 'true'));
      assert(await prompt.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'The whole example is visible');
      assert.deepEqual(await copy.boundingBox(), initialCopy, 'Switching examples keeps Copy still');
    }
    const custom = original + '\n\nBuild a roster for our film club.';
    await prompt.fill(custom);
    assert.deepEqual(await copy.boundingBox(), initialCopy, 'Reset appears without moving Copy');
    const height = await prompt.evaluate(el => el.offsetHeight);
    assert(await examples.first().evaluate(el => el.hasAttribute('data-edited')));
    await prompt.press('Control+Enter');
    assert.equal(await page.evaluate(() => window.lastCopy), custom);
    await examples.nth(1).click();
    assert.match(await prompt.inputValue(), /noticeboard/);
    await prompt.fill("My club");
    await examples.nth(2).click();
    assert.match(await prompt.inputValue(), /author filter/);
    assert.equal(await prompt.evaluate(el => el.offsetHeight), height);
    await examples.nth(1).click();
    assert.equal(await prompt.inputValue(), "My club");
    await examples.first().click();
    assert.equal(await prompt.inputValue(), custom);
    await copy.click();
    assert.equal(await page.evaluate(() => window.lastCopy), custom);
    await reset.click();
    assert.equal(await prompt.inputValue(), original);
    assert.equal(await examples.first().getAttribute('data-edited'), null);
    await reset.click();
    assert.equal(await prompt.inputValue(), custom);
    await prompt.fill('  ');
    assert.equal(await copy.isDisabled(), true);
    await prompt.fill(custom);
    await page.evaluate(() => { window.denyCopy = true; });
    await copy.click();
    await page.waitForFunction(() => document.activeElement.selectionEnd === document.activeElement.value?.length &&
      document.activeElement.selectionStart === 0);
    assert.equal(await prompt.inputValue(), custom);
    const keep = page.locator('[data-keep-starters]');
    assert.equal(await keep.isChecked(), false);
    await keep.check();
    await examples.nth(1).click();
    await reset.click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await copy.waitFor();
    assert.equal(await keep.isChecked(), true);
    assert.equal(await examples.nth(1).getAttribute('aria-pressed'), 'true');
    assert(await examples.first().evaluate(el => el.hasAttribute('data-edited')));
    assert.equal(await examples.nth(1).getAttribute('data-edited'), null);
    await reset.click();
    assert.equal(await prompt.inputValue(), 'My club');
    await examples.first().click();
    assert.equal(await prompt.inputValue(), custom);
    await keep.uncheck();
    assert.equal(await prompt.inputValue(), custom);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await copy.waitFor();
    assert.equal(await prompt.inputValue(), original);
    assert.equal(await keep.isChecked(), false);
    const menu = page.locator('.site-menu summary');
    await menu.click();
    const links = await page.locator('.site-menu-panel a:visible').evaluateAll(items =>
      items.map(item => ({ title: item.textContent.trim(), height: item.offsetHeight })));
    assert.equal(new Set(links.map(item => item.title)).size, links.length);
    assert(links.every(item => item.height >= 44));
    await page.keyboard.press('Escape');
    assert(await menu.evaluate(item => item === document.activeElement));
    await menu.click();
    const picker = page.locator('#page-section');
    await picker.waitFor();
    const count = await picker.locator('option').count();
    assert(count >= 3);
    await picker.selectOption({ index: count - 1 });
    await page.locator('.section-picker button').click();
    assert(await page.evaluate(() => document.activeElement.matches('#main h2') && !document.querySelector('.site-menu').open));
    if (width < 761) {
      const group = page.locator('.home-resource-index details').first();
      assert.equal(await group.evaluate(item => item.open), false);
      await group.locator('summary').click();
      assert(await group.locator('a').first().isVisible());
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    console.log(width, links.length, 'menu links, exact copy, reset, undo, empty and denied clipboard passed');
  }));
} finally {
  await browser.close();
}
