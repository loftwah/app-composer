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
    await p.goto(host + '?preset=trip-countries&display=slots&play=spark&theme=rave');
    await get('skin=rave').first().waitFor({ state: 'attached' });
    assert.equal(
      await p.locator('link[rel=canonical]').getAttribute('href'),
      'https://spin.loftwah.com/?preset=trip-countries',
    );
    assert.match(
      await p.locator('meta[property="og:image"]').first().getAttribute('content'),
      /atlas\/slots.jpg/,
    );
    assert.ok((await p.locator('.spin-directory nav a').count()) >= 287);
    await get('jump-packs').click();
    await get('filter-tag=travel').click();
    await get('filter-tag=food').click();
    await get('id=trip-food').waitFor();
    assert.equal(await p.locator('[data-library] [data-id]').count(), 1);
    await p.keyboard.press('Escape');
    await get('wheel-options').click();
    await get('skin=reef').click();
    await get('wheel-options').click();
    await get('spin-now').click();
    assert.ok((await get('wheel-panel').boundingBox()).y >= -1);
    for (let i = 0; i < (local ? 3 : 2); i++) {
      await p.waitForTimeout(280);
      await get('spin-now').click();
    }
    if (local) {
      await get('state=completed').waitFor();
      await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await get('share').click();
      await get('challenge').click();
      await p.waitForFunction(async () => (await navigator.clipboard.readText()).includes('Triple spark'));
      const challenge = await p.evaluate(() => navigator.clipboard.readText());
      assert.match(challenge, /theme=reef/);
      assert.match(challenge, /play=spark/);
      assert.doesNotMatch(challenge, /session=/);
    }
    const feedback = new URL(await get('owner-link').getAttribute('href'));
    assert.equal(feedback.searchParams.get('preset'), 'trip-countries');
    assert.equal(feedback.searchParams.has('session'), false);
    await p.goto(share + feedback.pathname + feedback.search);
    await p.locator('#spin-feedback a').first().waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    if (width === 390) {
      await p.goto(host + '?preset=trip-capitals&theme=sunset');
      await get('change-question').click();
      await p.fill('#new-question', 'Which city gets a week of our time?');
      await p.click('[data-write-question] button');
      await get('share').click();
      const [download] = await Promise.all([p.waitForEvent('download'), get('story').click()]);
      assert.equal(download.suggestedFilename(), 'spin-story.png');
      assert.equal(await download.failure(), null);
      assert.deepEqual(errors, []);
    }
    await p.close();
    console.log(width, 'discovery, themes, reels and feedback passed');
  }
} finally {
  await browser.close();
}
