import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.goto(process.argv[2] ?? 'https://composer.loftwah.com/share', { waitUntil: 'domcontentloaded' });
  const grid = page.locator('[data-artwork-grid][data-masonry]');
  await grid.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const tiles = grid.locator('.gallery-tile');
  const initial = await tiles.count();
  assert.ok(initial > 1);
  for (const loadMore of [false, true]) {
    if (loadMore) {
      await page.locator('[data-artwork-next]').click();
      await tiles.nth(initial).waitFor();
    }
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      if (!loadMore) {
        const toggle = page.locator('.gallery-more > summary');
        await toggle.click();
        const menu = await page.locator('.gallery-more .gallery-related').boundingBox();
        assert.ok(menu && menu.x >= 0 && menu.x + menu.width <= width, `More from Share clips at ${width}px`);
        await toggle.click();
      }
      await page.waitForFunction(() => {
        const grid = document.querySelector('[data-artwork-grid]');
        const style = getComputedStyle(grid);
        const columns = Number(style.getPropertyValue('--gallery-columns'));
        const gap = parseFloat(style.columnGap);
        const unit = (grid.clientWidth + gap) / columns;
        const tiles = [...grid.querySelectorAll('.gallery-tile')];
        const rects = tiles.map(tile => tile.getBoundingClientRect());
        return rects.every((rect, index) => {
          const wide = index === 0 && tiles[index].hasAttribute('data-lead') && columns >= 2;
          return Math.abs(rect.width + gap - unit * (wide ? 2 : 1)) < 1 &&
            rects.slice(index + 1).every(other =>
              rect.right <= other.left || rect.left >= other.right ||
              rect.bottom <= other.top || rect.top >= other.bottom);
        });
      });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      console.log(width, await tiles.count(), 'pieces fit without overlap');
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await tiles.first().locator('[data-artwork-open]').click();
  const piece = page.locator('[data-gallery-dialog] [data-gallery-piece]');
  await piece.waitFor();
  const reactions = piece.locator('.gallery-piece-reactions');
  assert.ok((await reactions.boundingBox()).y < (await piece.locator('.gallery-image-actions > .gallery-file-action').boundingBox()).y);
  const like = reactions.locator('a[aria-label^="Sign in to like"]');
  const redirect = new URL(await like.getAttribute('href'), page.url()).searchParams.get('redirect');
  assert.equal(new URL(redirect, page.url()).pathname, new URL(page.url()).pathname);
  assert.ok(redirect.endsWith('#artwork-quick-like'));
  const similar = new URL(await reactions.locator('.gallery-similar').getAttribute('href'), page.url());
  assert.equal(similar.searchParams.get('related'), await tiles.first().getAttribute('data-artwork-id'));
} finally {
  await browser.close();
}
