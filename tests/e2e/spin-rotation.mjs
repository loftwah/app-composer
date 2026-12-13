import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4532/spin';
const local = new URL(host).hostname === '127.0.0.1';
const share = local ? new URL(host).origin : 'https://composer.loftwah.com';
const browser = await chromium.launch();
try {
  for (const width of [320, 390, 820, 1366]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 320 ? 640 : 844 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    const get = (name) => p.locator('[data-' + name + ']');
    await p.goto(share + '/share/spin');
    await get('poster-filter').selectOption('arcade');
    assert.equal(await p.locator('[data-poster-group]:visible').count(), 6);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const url = new URL(await get('open-group').getAttribute('href'));
    assert.equal(url.searchParams.get('explore'), 'arcade');
    await p.goto(host + url.search);
    await get('library').waitFor();
    assert.equal(await p.locator('[data-library] [data-id]').count(), 6);
    await get('id=quakeworld').click();
    await get('pack-badge').click();
    assert.equal(await get('lineup-list').locator('li').count(), 14);
    await get('lineup-search').fill('spaz');
    assert.equal(await get('lineup-list').innerText(), 'Spaz4');
    await get('lineup').locator('form button').click();
    await get('share').click();
    assert.match(await get('pack-save').getAttribute('href'), /rotation\/quakeworld.jpg/);
    await p.keyboard.press('Escape');
    await p.goto(host + '?preset=chainsaw-man');
    await get('spin-now').waitFor();
    await get('pack-badge').click();
    assert.equal(await get('lineup-list').locator('li').count(), 152);
    assert.ok(await get('lineup-note').isVisible());
    await p.keyboard.press('Escape');
    if (local) {
      await get('spin-now').click();
      await p.waitForSelector('[data-state=completed]');
      await get('pack-badge').click();
      assert.equal(await get('lineup-list').locator('li').count(), 152);
      await p.keyboard.press('Escape');
      await get('share').click();
      await p.waitForSelector('[data-save-image]:enabled');
    }
    await p.goto(share + '/share/artwork/composer-spin-rotation-quakeworld');
    assert.match(await p.title(), /QuakeWorld/);
    assert.deepEqual(errors, []);
    console.log(width, 'posters, filtered link, name search, large wheel and artwork passed');
    await p.close();
  }
} finally {
  await browser.close();
}
