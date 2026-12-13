import assert from 'node:assert/strict';
const engines = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4361/spin';
const browser = await engines[process.argv[3] ?? 'chromium'].launch();
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(9000);
  const errors = [];
  const clips = new Set();
  p.on('response', (response) => {
    if (response.ok() && response.url().includes('/spin-brand/sounds/')) clips.add(response.url());
  });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.played = [];
    for (const proto of [AudioBufferSourceNode.prototype, OscillatorNode.prototype]) {
      const original = proto.start;
      proto.start = function (...args) {
        const result = original.apply(this, args);
        window.played.push(this.buffer?.duration ?? 0);
        return result;
      };
    }
  });
  await p.goto(host);
  await p.locator('[data-pad]').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  for (const [width, columns] of [[1280, 8], [844, 4], [390, 4], [320, 2]]) {
    await p.setViewportSize({ width, height: 844 });
    const pads = await p.locator('[data-pad]').evaluateAll((nodes) =>
      nodes.map((el) => [el.offsetLeft, el.offsetTop, el.scrollWidth - el.clientWidth]));
    assert.equal(pads.length, 8);
    assert.equal(new Set(pads.map(([x]) => x)).size, columns, 'columns at ' + width);
    assert.equal(new Set(pads.map(([, y]) => y)).size, 8 / columns);
    assert.ok(pads.every(([, , overflow]) => overflow <= 1));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  const quickPad = p.locator('[data-pad="0"]');
  await p.locator('[data-switch="Hype"]').click();
  assert.equal(await quickPad.getAttribute('aria-label'), 'Play Crowd roar');
  const height = await p.locator('[data-console]').evaluate((el) => el.offsetHeight);
  await quickPad.hover();
  await p.mouse.down();
  await p.waitForFunction(() => window.played.length === 1);
  await p.mouse.up();
  await p.locator('[data-quick-cut]').click();
  assert.equal(await p.evaluate(() => window.played.length), 1);
  assert.equal(await p.locator('[data-playing]').count(), 0);
  assert.equal(await p.locator('[data-console]').evaluate((el) => el.offsetHeight), height);
  await p.locator('[data-quick-volume]').fill('45');
  assert.equal(await p.locator('[data-pad-volume]').inputValue(), '45');
  await p.locator('[data-quick-mute]').click();
  await quickPad.click();
  assert.equal(await p.evaluate(() => window.played.length), 1);
  await p.locator('[data-quick-mute]').click();
  await p.locator('[data-quick-random]').click();
  await p.waitForFunction(() => window.played.filter((duration) => duration > 0).length === 2);
  await p.goto(host + '?sound=horn');
  const item = (id) => p.locator('[data-' + id + ']');
  const click = (id) => item(id).click();
  await item('deck').waitFor();
  assert.equal(await item('deck-status').textContent(), 'Air horn');
  assert.equal(await p.evaluate(() => window.played.length), 0);
  const bounds = await p.locator('.deck .keys').boundingBox();
  const names = new Set();
  for (const bank of await item('bank').all()) {
    await bank.click();
    assert.deepEqual(await p.locator('.deck .keys').boundingBox(), bounds);
    for (const key of await item('key').all()) {
      const label = await key.getAttribute('aria-label');
      names.add(label);
      const count = await p.evaluate(() => window.played.length);
      await key.click();
      await p.waitForFunction((before) => window.played.length > before, count, { timeout: 5000 });
      const active = await p.locator('[data-key][data-playing]').count();
      assert.ok(active <= 4);
      assert.ok(await p.evaluate(() => {
        const inline = [...document.querySelectorAll('[data-pad]')];
        return [...document.querySelectorAll('[data-key]')].every((key, i) =>
          key.hasAttribute('data-playing') === inline[i].hasAttribute('data-playing'));
      }));
    }
  }
  assert.equal(names.size, 48);
  assert.equal(clips.size, 40);
  await p.keyboard.press('0');
  assert.equal(await item('playing').count(), 0);
  await click('deck-mute');
  await click('key="2"');
  assert.equal(await item('playing').count(), 0);
  await click('deck-mute');
  await click('bank="Reacts"');
  await p.keyboard.press('2');
  await item('playing').first().waitFor();
  await click('win-pad');
  await p.getByRole('button', { name: 'Close soundboard' }).click();
  await p.goto(host + '?preset=trip-japan');
  await p.locator('.stage-nav [data-open-deck]').click();
  assert.match(await item('current-win').textContent(), /Air horn/);
  await p.keyboard.press('Escape');
  if (['127.0.0.1', 'localhost'].includes(new URL(host).hostname)) {
    await click('spin-now');
    await p.waitForFunction(() => window.played.some((d) => Math.abs(d - 1.986) < 0.12));
  }
  assert.deepEqual(errors, []);
  console.log('48 pads, bank dimensions, mute, shortcuts, stop, deep link and win preference passed');
} finally {
  await browser.close();
}
