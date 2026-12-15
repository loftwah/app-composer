import assert from 'node:assert/strict';
const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4361/spin';
const b = await engines[process.argv[3] ?? 'chromium'].launch();
try {
  await Promise.all(
    [
      [320, 640],
      [390, 844],
      [820, 900],
      [1366, 860],
    ].map(async ([width, height]) => {
      const p = await b.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      p.setDefaultTimeout(10000);
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.addInitScript(() => {
        const native = crypto.getRandomValues.bind(crypto);
        let seq = [0, 1, 2, 1, 2];
        crypto.getRandomValues = (a) => (a.length === 1 && seq.length ? ((a[0] = seq.shift()), a) : native(a));
      });
      const states = {};
      const snap = async (key) => {
        await p.evaluate(() => document.fonts.ready);
        states[key] = await p.evaluate(() =>
          ['[data-home-stage]', '[data-spin-heading]', '.wheel-actions', '.wheel-panel'].flatMap((s) => {
            let r = document.querySelector(s).getBoundingClientRect();
            return [r.x, r.y + scrollY, r.width, r.height].map(Math.round);
          }),
        );
        if (key !== 'wheel') assert.deepEqual(states[key], states.wheel, width + ' ' + key);
        if (width < 760) assert.ok(states[key][9] + states[key][11] <= height);
      };
      const click = (s) => p.click('[data-' + s + ']');
      await p.goto(host + '?preset=chainsaw-man');
      await p.waitForSelector('[data-spin-now]:enabled');
      await snap('wheel');
      const library = p.locator('[data-library]');
      await click('browse-wheels');
      const cards = library.locator('section [data-id]');
      const initial = await cards.count();
      assert.ok(initial > 0 && initial < parseInt(await library.locator('output').innerText(), 10));
      await cards.last().focus();
      assert.ok((await cards.count()) > initial);
      await library.locator('form button').click();
      await click('travel');
      const bounds = await library.boundingBox();
      await library.locator('input[type=search]').fill('Fushimi');
      assert.equal(await library.locator('[data-id=trip-japan]').count(), 1);
      assert.deepEqual(await library.boundingBox(), bounds);
      await library.locator('input[type=search]').fill('no results please');
      assert.deepEqual(await library.boundingBox(), bounds);
      await library.locator('form button').click();
      await snap('browse');
      await click('view=slots');
      await snap('slots');
      await click('spin-now');
      await p.waitForSelector('[data-holds]:visible');
      await snap('miss');
      await click('wheel-options');
      await click('game-skip');
      await click('wheel-options');
      await snap('quick');
      await click('step="1"');
      assert.equal(new URL(p.url()).searchParams.get('variant'), 'meowy');
      await snap('next');
      await click('step="-1"');
      await snap('previous');
      await click('change-question');
      await p.getByRole('button', { name: 'Who gets the aux cord on a road trip?' }).click();
      await snap('question');
      assert.equal(new URL(p.url()).searchParams.get('variant'), 'roadtrip');
      if (['localhost', '127.0.0.1'].includes(new URL(host).hostname)) {
        await click('spin-now');
        await p.waitForSelector('[data-state=completed]');
        await snap('won');
        await click('share');
        await p.waitForSelector('[data-save-image]:enabled');
        await snap('share');
        // Exercise copy feedback without touching the system clipboard.
        await p.evaluate(() => {
          Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } });
        });
        await click('copy-link');
        const notice = p.locator('[data-share-feedback]');
        await notice.waitFor();
        assert.equal(await notice.innerText(), 'Link copied.');
        const box = await notice.boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= height, 'Share status must be in view');
        await p.click('[aria-label="Close sharing"]');
        await snap('closed');
      }
      assert.deepEqual(errors, []);
      await p.close();
    }),
  );
} finally {
  await b.close();
}
