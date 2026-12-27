import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4532/spin';
const browser = await chromium.launch();
try {
  for (const width of [320, 390, 820, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: width === 320 ? 640 : 844 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const get = (name) => page.locator('[data-' + name + ']');
    const explore = get('jump-packs');
    const library = get('library');
    const search = library.locator('input[type=search]');
    const fits = async () =>
      assert.ok(
        await library.evaluate((d) =>
          [d, d.querySelector('section')].every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
      );
    await page.goto(host + '?explore=1');
    await library.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const total = Number.parseInt(await library.locator('output').first().textContent(), 10);
    assert.ok(total >= 244);
    const cards = library.locator('[data-id]');
    assert.equal(await cards.count(), 24);
    for (let count = 24; count < total; count += 24) {
      await cards.last().focus();
      await page.waitForFunction(before => document.querySelectorAll('[data-library] [data-id]').length > before, count);
    }
    assert.equal(await cards.count(), total);
    assert.equal(new Set(await cards.evaluateAll(nodes => nodes.map(n => n.dataset.id))).size, total);
    assert.ok(!page.url().includes('explore='));
    await fits();
    await search.fill('flip a coin');
    await search.press('Enter');
    await library.waitFor({ state: 'hidden' });
    assert.match(page.url(), /preset=coin/);
    const before = await explore.boundingBox();
    await explore.hover();
    await page.waitForTimeout(200);
    assert.deepEqual(await explore.boundingBox(), before);
    assert.notEqual(
      await explore.evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(255, 255, 255)',
    );
    await explore.click();
    await get('mine').click();
    await library.getByText('Heads or tails', { exact: true }).click();
    await get('shelf="1"').click();
    await page.locator('[data-pack-link=yes]:visible').click();
    assert.match(page.url(), /preset=yes/);
    await get('all-packs').click();
    await search.fill('Sunbury desserts');
    await get('id=eat-sunbury-desserts').click();
    assert.match(await get('spin-heading').textContent(), /dessert in Sunbury/);
    await explore.click();
    await search.fill('Cats, Dogs, Birds');
    await get('list').click();
    assert.equal(await get('choices-list').locator('li').count(), 3);
    await explore.click();
    await search.fill('coin');
    await get('mix').click();
    await fits();
    await get('choice=Heads').first().click();
    await get('choice=Tails').first().click();
    await get('mix-use').click();
    assert.equal(await get('choices-list').locator('li').count(), 2);
    await explore.click();
    await search.fill('Which alpaca gets a nickname?');
    await library.locator('[data-empty] button').click();
    assert.equal(await page.locator('[name=question]').inputValue(), 'Which alpaca gets a nickname?');
    await page.keyboard.press('Escape');
    await explore.click();
    await search.evaluate((input) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', Array.from({ length: 160 }, (_, i) => 'Name ' + i).join('\n'));
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    await get('list').click();
    assert.equal(await get('choices-list').locator('li').count(), 160);
    await explore.click();
    await get('explore-local').click();
    await get('local').waitFor();
    assert.deepEqual(errors, []);
    console.log(width, 'Explore, hover, recent picks, shortcuts, lists, mixing, custom and local passed');
    await page.close();
  }
} finally {
  await browser.close();
}
