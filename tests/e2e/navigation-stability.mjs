import assert from 'node:assert/strict';

const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
const origin = process.argv[2] ?? 'http://127.0.0.1:4321';

async function measure(page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const controls = document.querySelectorAll(
      '.site-header, .site-header .brand img, .brand-copy, .nav-direct, .site-menu summary, .site-account, [data-open-apps], #theme-toggle',
    );
    return Array.from(controls).filter(item => item.offsetWidth).map(item => {
      const { x, y, width, height } = item.getBoundingClientRect();
      return [x, y, width, height].map(Math.round);
    });
  });
}

try {
  for (const width of [320, 390, 430, 768, 861, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    const home = await measure(page);
    assert.ok(home.length >= 7);
    for (const path of ['/prompts', '/projects', '/learn', '/media-studio', '/docs']) {
      const link = page.locator(`.site-navigation a[href$="${path}"]:visible`);
      if (!await link.count()) await page.locator('.site-menu summary').click();
      await link.click();
      await page.waitForURL(url => url.pathname === path, { waitUntil: 'domcontentloaded' });
      assert.deepEqual(await measure(page), home, `${width}px header moved at ${path}`);
    }
    await page.locator('.docs-hero-link[href="/docs/how-it-works"]').click();
    const toggle = page.locator('.docs-toc button');
    await page.locator('.docs-toc[data-ready]').waitFor();
    if (width < 960) {
      await toggle.click();
      await page.keyboard.press('Escape');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      await toggle.click();
    }
    const target = page.locator('.docs-toc a[href="#updates-and-rollback"]');
    await target.click();
    await page.waitForSelector('.docs-toc a[href="#updates-and-rollback"][aria-current]', { state: 'attached' });
    if (width < 960) assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(await page.locator('#updates-and-rollback h2').evaluate(el => {
      const top = el.getBoundingClientRect().top;
      return top >= 60 && top < innerHeight;
    }));
    console.log(width, 'header and guide passed');
    await page.close();
  }
} finally {
  await browser.close();
}
