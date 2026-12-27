import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
const origin = process.argv[2] ?? 'https://maestro.loftwah.com';
try {
  for (const width of [320, 390, 820, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, javaScriptEnabled: false });
    page.setDefaultTimeout(5000);
    await page.goto(new URL('/projects', origin).href);
    const options = page.locator('.project-reel input');
    const visible = page.locator('.flagship-image:visible');
    const projects = page.locator('[data-project]:visible');
    const count = await projects.count();
    assert(count > 0);
    await options.first().focus();
    const top = (await page.locator('.project-reel label').first().boundingBox()).y;
    for (const href of ['/media-studio/films#studio-teaser', '/prints-desktop', '/showcase/']) {
      assert.equal(await visible.count(), 1);
      assert.equal(await visible.locator('a').getAttribute('href'), href);
      assert(await visible.locator('img').evaluate(img => img.naturalWidth > 0));
      assert.equal(await projects.count(), count);
      assert.equal((await page.locator('.project-reel label').first().boundingBox()).y, top);
      await page.keyboard.press('ArrowRight');
    }
    await page.close();
    const library = await browser.newPage({ viewport: { width, height: 844 } });
    library.setDefaultTimeout(5000);
    await library.goto(new URL('/apps', origin).href);
    await library.locator('#app-search').fill('sign a PDF');
    assert.equal(await library.locator('[data-app]:visible').first().getAttribute('id'), 'paperwork');
    await library.locator('#app-search').fill('missing-app-123456');
    await library.locator('#app-clear-filters').click();
    const entries = library.locator('[data-app]');
    assert.equal(await library.locator('[data-app]:visible').count(), await entries.count());
    for (const entry of await entries.all()) {
      assert.equal(await entry.locator('.entry-cover').getAttribute('href'), await entry.locator('.entry-open').getAttribute('href'));
    }
    console.log(width, await entries.count(), 'covers, search, recovery and keyboard previews passed');
    await library.close();
  }
} finally {
  await browser.close();
}
