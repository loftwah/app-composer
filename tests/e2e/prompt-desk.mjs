import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
const url = process.argv[2] ?? 'https://maestro.loftwah.com/prompts';
try {
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(url, { waitUntil: 'domcontentloaded' });
  const count = await plain.locator('[data-prompt-preview]:visible').count();
  assert(count > 0);
  assert.equal(await plain.locator('[data-task-row]').count(), count);
  await Promise.all([320, 390, 820, 1366].map(async width => {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 800 });
    page.setDefaultTimeout(8000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { async writeText(value) {
        if (window.deny) throw new Error('Denied');
        window.copied = value;
      } } });
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#prompt-search');
    await page.evaluate(() => document.fonts.ready);
    if (width === 820 || width === 320) await page.click('#theme-toggle');
    const field = page.locator('#setup-project');
    const copy = page.locator('[data-copy-completed=setup]');
    const positions = await Promise.all([field, copy].map(async item => Math.round((await item.boundingBox()).y)));
    if (width === 390) assert(positions[1] < 800);
    await page.click('.prompt-guides summary');
    assert(await page.locator('.prompt-guides a').first().isVisible());
    await page.keyboard.press('Escape');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await field.fill('Weekend film club');
    await copy.click();
    const text = await page.locator('[data-prompt-preview=setup]').textContent();
    assert.match(text, /Weekend film club/);
    assert.equal(await page.evaluate(() => window.copied), text);
    await page.click('.prompt-draft-controls summary');
    await page.click('[data-save]');
    assert.equal(await page.inputValue('#build-project'), 'Weekend film club');
    await page.evaluate(() => {
      const key = 'composer:prompt-library:v1';
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved.modules['public-site-search']?.project) throw new Error('Unexpected shared project');
      saved.modules['public-site-search'] = { project: 'Weekend film club' };
      localStorage.setItem(key, JSON.stringify(saved));
    });
    await field.fill('Different idea');
    await page.click('[data-restore]');
    assert.equal(await field.inputValue(), 'Weekend film club');
    await page.click('[data-reset]');
    await page.keyboard.press('Escape');
    assert.equal(await field.inputValue(), 'Weekend film club');
    await page.click('[data-reset]');
    await page.click('[data-clear-dialog] [value=clear]');
    await page.waitForFunction(() => !document.querySelector('#setup-project').value);
    await page.click('[data-restore]');
    assert.match(await page.textContent('[data-draft-status]'), /No usable/);
    if (width <= 900) await page.click('[data-show-jobs]');
    assert.equal(await page.locator('[data-task-row]:visible').count(), count);
    await page.fill('#prompt-search', 'zzznosuchjob');
    await page.click('[data-clear-search]');
    await page.fill('#prompt-search', 'build an app');
    await page.press('#prompt-search', 'Enter');
    await page.waitForSelector('#build:visible');
    await page.click('[data-copy-completed=build]');
    assert(await page.locator('#build [aria-invalid=true]').first().evaluate(el => el === document.activeElement));
    await page.evaluate(() => { window.deny = true; });
    await page.click('[data-copy-template=build]');
    const manual = page.locator('[data-manual=build] textarea');
    assert.equal(await manual.inputValue(), await page.textContent('[data-prompt-preview=build]'));
    assert(await manual.evaluate(el => el.selectionEnd === el.value.length && el.selectionStart === 0));
    console.log(width, positions, count, 'jobs, search, copy, required field, restore, cancel, clear and manual selection passed');
  }));
} finally {
  await browser.close();
}
