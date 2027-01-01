import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4532/spin';
const browser = await chromium.launch();
try {
  for (const width of [320, 390, 820, 1366]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 640 : 844 },
      geolocation: { latitude: -32.33, longitude: 115.815 },
      permissions: width === 320 ? [] : ['geolocation'],
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const get = (key) => page.locator('[data-' + key + ']');
    await page.goto(host);
    await page.waitForSelector('[data-spin-now]:enabled');
    await page.evaluate(() => document.fonts.ready);
    assert.match(await get('pack-badge').textContent(), /8 choices · Fast food/);
    await get('quick-chains').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const bounds = () =>
      page.evaluate(() =>
        ['quick-chains', 'quick-preset=game', 'quick-preset=weekend', 'home-stage', 'spin-now'].map((key) => {
          const { x, y, width, height } = document
            .querySelector('[data-' + key + ']')
            .getBoundingClientRect();
          return [x, y, width, height].map(Math.round);
        }),
      );
    const start = await bounds();
    for (const key of ['quick-preset=game', 'quick-chains', 'quick-preset=weekend', 'quick-chains']) {
      await get(key).click();
      assert.deepEqual(await bounds(), start, key + ' at ' + width);
    }
    await get('local-open').click();
    assert.ok((await get('place').count()) >= 26);
    assert.ok(await get('local').evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
    await get('place=eat-sunbury').click();
    await get('menu=eat-sunbury-all').waitFor();
    assert.ok(await get('back').evaluate((button) => button === document.activeElement));
    await get('back').click();
    assert.ok(await get('place=eat-sunbury').evaluate((button) => button === document.activeElement));
    await page.evaluate(() => {
      const pending = [];
      Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
        configurable: true,
        value: (success, error) => pending.push({ success, error }),
      });
      window.finishNearby = (ok) => {
        const request = pending.shift();
        if (ok) request.success({ coords: { latitude: -32.33, longitude: 115.815 } });
        else request.error();
      };
    });
    await get('locate').click();
    await get('food-search').fill('3429');
    await page.evaluate(() => window.finishNearby(true));
    assert.equal(await get('food-search').inputValue(), '3429');
    assert.ok(await get('menu=eat-sunbury-desserts').isVisible());
    assert.ok(await get('locate').isEnabled());
    await get('food-search').fill('');
    await get('locate').click();
    await page.getByRole('button', { name: 'Close food wheel' }).click();
    await get('local-open').click();
    assert.ok(await get('locate').isEnabled());
    await get('locate').click();
    await page.evaluate(() => window.finishNearby(false));
    assert.ok(await get('locate').isDisabled());
    assert.match(await get('food-status').textContent(), /Finding/);
    await page.evaluate(() => window.finishNearby(true));
    assert.equal(await get('place').first().getAttribute('data-place'), 'eat-baldivis');
    await page.getByRole('button', { name: 'Close food wheel' }).click();
    await get('local-open').click();
    assert.doesNotMatch(await get('food-results').textContent(), / km/);
    await page.evaluate(() => {
      delete navigator.geolocation.getCurrentPosition;
      delete window.finishNearby;
    });
    await get('locate').click();
    if (width === 320) await page.getByText(/Location unavailable/).waitFor();
    else
      await page.waitForFunction(
        () => document.querySelector('[data-place]')?.dataset.place === 'eat-baldivis',
      );
    await get('food-search').fill('3429');
    await get('menu=eat-sunbury-desserts').click();
    await page.waitForSelector('[data-spin-now]:enabled');
    assert.match(await get('spin-heading').textContent(), /dessert in Sunbury/);
    await get('share').click();
    await get('pack-save').waitFor();
    assert.match(await get('pack-save').getAttribute('href'), /arcade\/desserts.jpg$/);
    assert.match(await get('share-url').inputValue(), /preset=eat-sunbury-desserts/);
    await page.keyboard.press('Escape');
    await get('add-place').click();
    await page.locator('[name=entry]').fill('Local test bakery');
    await get('editor-done').click();
    await get('share').click();
    assert.match(decodeURIComponent(await get('share-url').inputValue()), /Local[+ ]test[+ ]bakery/);
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    console.log(width, 'presets, nearby, search, share and editing passed');
    await page.close();
  }
} finally {
  await browser.close();
}
