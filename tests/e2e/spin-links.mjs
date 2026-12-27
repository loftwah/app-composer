import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
const url = process.argv[2] ?? 'https://spin.loftwah.com/';
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  context.setDefaultTimeout(8000);
  async function open(fragment) {
    const page = await context.newPage();
    await page.goto(url + fragment, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('[data-result]').textContent !== 'Loading wheel…');
    return page;
  }
  async function check(page, disabled, prompt) {
    for (const name of ['spin-now', 'spin-hub', 'share']) {
      assert.equal(await page.isDisabled('[data-' + name + ']'), disabled, name);
    }
    assert.match(await page.textContent('[data-result]'), prompt);
  }
  for (const fragment of ['#wheel=', '#wheel=%7B', '#wheel=%7B%7D']) {
    const page = await open(fragment);
    await check(page, true, /Edit wheel/);
    assert.match(await page.textContent('[data-result-label]'), /open this link/);
    assert.equal(await page.locator('[data-control=label]').count(), 0);
    if (await page.isVisible('[data-wheel-options]')) await page.click('[data-wheel-options]');
    await page.click('[data-quick-preset=game]');
    await check(page, false, /Tap or flick/);
    assert.equal(new URL(page.url()).hash, '');
    await page.close();
  }
  const config = { question: 'Trip?', entries: ['Bus', 'Train'], bestOf: 5 };
  const page = await open('#' + new URLSearchParams({ wheel: JSON.stringify(config), edit: '1' }));
  await check(page, false, /Tap or flick/);
  assert.equal(await page.inputValue('[name=bestOf]'), '5');
  assert.equal(await page.inputValue('[name=question]'), config.question);
  const first = page.locator('[data-control=label]').first();
  await first.fill('train');
  await check(page, true, /different names/);
  await first.fill('Bike');
  await page.fill('[name=question]', '  ');
  await check(page, true, /Add a question/);
  await page.fill('[name=question]', 'How do we get there?');
  await check(page, false, /Tap or flick/);
  console.log('Verified damaged links, preset recovery, valid best-of-five, duplicates and blank questions.');
} finally {
  await browser.close();
}
