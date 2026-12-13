import assert from 'node:assert/strict';
const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:4385/spin');
const b = await engines[process.argv[3] ?? 'chromium'].launch();
try {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1280, 800],
  ]) {
    const p = await b.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(8000);
    await p.addInitScript(() => {
      const random = crypto.getRandomValues.bind(crypto);
      const seq = [0, 1, 2, 1, 2];
      crypto.getRandomValues = (a) => (a.length === 1 && seq.length ? ((a[0] = seq.shift()), a) : random(a));
    });
    await p.goto(url + '?preset=fast-food-three&display=slots');
    await p.locator('[data-expand]').click();
    const bounds = () =>
      p.evaluate(() =>
        ['[data-wheel]', '[data-arena-spin]'].map((selector) => {
          const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
          return [x, y, width, height].map(Math.round);
        }),
      );
    const start = await bounds();
    const pull = p.locator('[data-arena-spin]');
    await pull.click();
    await p.locator('[data-holds]').waitFor();
    assert.deepEqual(await bounds(), start, 'First pull at ' + width);
    await pull.click();
    await p.locator('[data-reel="1"][aria-label*="nudge"]').waitFor();
    assert.deepEqual(await bounds(), start, 'Nudge at ' + width);
    await p.locator('[data-reel="1"]').click();
    assert.deepEqual(await bounds(), start, 'After nudge at ' + width);
    await p.close();
  }
  {
    const p = await b.newPage();
    await p.goto(url + '?preset=fast-food-three&display=slots&play=quick');
    await p.getByRole('link', { name: '8 fast food chains' }).click();
    await p.locator('[data-game-skip][aria-pressed=true]').waitFor();
    await p.waitForFunction(() => document.querySelectorAll('[data-arena-choices] img').length === 8);
    await p.evaluate(() =>
      Promise.all([...document.querySelectorAll('[data-arena-choices] img')].map((img) => img.decode())),
    );
    assert.equal(
      await p
        .locator('[data-pack-link]')
        .evaluateAll((links) => links.every((a) => new URL(a.href).searchParams.get('play') === 'quick')),
      true,
    );
    await p.close();
  }
  if (['localhost', '127.0.0.1'].includes(url.hostname)) {
    const p = await b.newPage();
    p.setDefaultTimeout(10000);
    await p.addInitScript(() => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (a) => (a.length === 1 ? ((a[0] = 1), a) : random(a));
    });
    let resume;
    const hold = new Promise((resolve) => {
      resume = resolve;
    });
    await p.route('**/api/spin?id=*', async (route) => {
      await hold;
      await route.continue();
    });
    await p.goto(url + '?preset=fast-food-three&display=slots');
    await p.locator('[data-spin-now]').click();
    await p.locator('[data-result]', { hasText: 'Decision unlocked!' }).waitFor();
    const image = () => p.locator('[data-wheel]').evaluate((c) => c.toDataURL());
    const matched = await image();
    await p.waitForURL('**/*session=*');
    assert.ok((await image()) === matched, 'Hold matched reels until the result is ready');
    resume();
    await p.locator('[data-state=completed]').waitFor();
    await p.close();
  }
  console.log('Slots kept the cabinet and controls in place');
} finally {
  await b.close();
}
