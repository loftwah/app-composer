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
      assert.ok((await item('playing').count()) <= 4);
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
