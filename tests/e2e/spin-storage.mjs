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
  async function expectSaved(page, titles) {
    await page.waitForFunction(expected => {
      const options = document.querySelectorAll('[data-saved-wheels] option');
      return JSON.stringify([...options].slice(1).map(option => option.text)) === JSON.stringify(expected);
    }, titles);
  }
  async function act(page, action, expected) {
    const button = page.locator('[data-' + action + '-wheel]');
    await button.click();
    await page.locator('[data-' + action + '-wheel]:enabled').waitFor({ state: 'attached' });
    assert.match(await page.textContent('[data-editor-message]'), expected);
  }
  await a.evaluate(() => {
    const draft = {
      savedId: 'legacy', question: 'Original', bestOf: '3', preset: 'custom',
      choices: ['One', 'Two'].map(label => ({ label, enabled: true })),
    };
    localStorage.setItem('composer-spin-wheels-v1', JSON.stringify({
      wheels: [{ title: draft.question, id: draft.savedId, draft }], favourites: [], recent: [], suburb: '',
    }));
  });
  const legacy = await open();
  await legacy.selectOption('[data-saved-wheels]', { label: 'Original' });
  assert.equal(await legacy.inputValue('[name=bestOf]'), '3');
  await title(legacy, 'Updated');
  await act(legacy, 'save', /Wheel saved/);
  await expectSaved(a, ['Updated']);
  await a.selectOption('[data-saved-wheels]', { label: 'Updated' });
  await act(a, 'remove', /Saved copy removed/);
  await expectSaved(legacy, []);
  await legacy.close();
  await title(a, 'North');
  await act(a, 'save', /Wheel saved/);
  await title(b, 'South');
  await expectSaved(b, ['North']);
  await act(b, 'save', /Wheel saved/);
  await expectSaved(a, ['South', 'North']);
  await b.selectOption('[data-saved-wheels]', { label: 'North' });
  await title(a, 'West');
  await act(a, 'save', /Wheel saved/);
  await act(b, 'save', /another tab/);
  await act(b, 'remove', /another tab/);
  await b.evaluate(() => {
    window.restoreStorage = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await act(b, 'duplicate', /Couldn’t save/);
  assert.equal(await b.locator('[data-saved-wheels] option').count(), 3);
  await expectSaved(b, ['South', 'West']);
  await b.evaluate(() => { IDBObjectStore.prototype.put = window.restoreStorage; });
  await act(b, 'duplicate', /Copy saved/);
  await expectSaved(a, ['North (copy)', 'South', 'West']);
  await act(b, 'remove', /Saved copy removed/);
  const fresh = await open();
  await expectSaved(fresh, ['South', 'West']);
  const pages = [a, b];
  for (let pair = 0; pair < 11; pair++) {
    await Promise.all(pages.map((page, index) => title(page, 'Pair ' + pair + '-' + index)));
    await Promise.all(pages.map(page => act(page, 'duplicate', /Copy saved/)));
  }
  const last = await open();
  await last.waitForFunction(() => document.querySelectorAll('[data-saved-wheels] option').length === 25);
  const titles = await last.locator('[data-saved-wheels] option').allTextContents();
  assert.equal(new Set(titles).size, 25);
  await act(last, 'duplicate', /24 saved wheels/);
  await Promise.all(pages.map(page => page.selectOption('[data-saved-wheels]', { label: 'West' })));
  await Promise.all(pages.map((page, index) => title(page, 'Contender ' + index)));
  await Promise.all(pages.map(page => act(page, 'save', /Wheel saved|another tab/)));
  const messages = await Promise.all(pages.map(page => page.textContent('[data-editor-message]')));
  assert.equal(messages.filter(message => message.includes('another tab')).length, 1);
  console.log('Verified 24 wheels, concurrent saves, stale edits and removal, quota failure, retry and reopen.');
} finally {
  await browser.close();
}
