import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
const url = process.argv[2] ?? 'https://spin.loftwah.com/';
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  context.setDefaultTimeout(8000);
  async function open() {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-choices-list] input').first().waitFor({ state: 'attached' });
    await page.locator('[data-edit-choices]').click();
    await page.locator('.saved-wheels summary').click();
    return page;
  }
  const [a, b] = await Promise.all([open(), open()]);
  const title = (page, text) => page.fill('[name=question]', text);
  const saved = page => page.evaluate(() =>
    JSON.parse(localStorage.getItem('composer-spin-wheels-v1')).wheels.map(wheel => wheel.title));
  async function act(page, action, expected) {
    const button = page.locator('[data-' + action + '-wheel]');
    await button.click();
    await page.locator('[data-' + action + '-wheel]:enabled').waitFor();
    assert.match(await page.textContent('[data-editor-message]'), expected);
  }
  await title(a, 'North');
  await act(a, 'save', /Wheel saved/);
  await title(b, 'South');
  assert.deepEqual(await saved(b), ['North']);
  await act(b, 'save', /Wheel saved/);
  assert.deepEqual(await saved(a), ['South', 'North']);
  await b.selectOption('[data-saved-wheels]', { label: 'North' });
  await title(a, 'West');
  await act(a, 'save', /Wheel saved/);
  await act(b, 'save', /another tab/);
  await act(b, 'remove', /another tab/);
  await b.evaluate(() => {
    window.restoreStorage = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await act(b, 'duplicate', /Couldn’t save/);
  assert.equal(await b.locator('[data-saved-wheels] option').count(), 3);
  assert.deepEqual(await saved(b), ['South', 'West']);
  await b.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; });
  await act(b, 'duplicate', /Copy saved/);
  assert.deepEqual(await saved(a), ['North (copy)', 'South', 'West']);
  await act(b, 'remove', /Saved copy removed/);
  const fresh = await open();
  assert.deepEqual(await fresh.locator('[data-saved-wheels] option').allTextContents(),
    ['Open a saved wheel', 'South', 'West']);
  console.log('Verified two-tab saves, stale updates and removals, quota failure, retry and reopen.');
} finally {
  await browser.close();
}
