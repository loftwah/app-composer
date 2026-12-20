import assert from 'node:assert/strict';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const host = process.argv[2] ?? 'http://127.0.0.1:4481/spin';
for (const [engine, width] of [[webkit,390],[chromium,320],[chromium,1440]]) {
  const browser = await engine.launch();
  try {
    for (const mute of [false,true]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 }, reducedMotion: 'reduce',
        hasTouch: width < 500, isMobile: width < 500,
      });
      page.setDefaultTimeout(9000);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        // Release the simulated device only after the instant replay has ended.
        window.tones = [];
        window.AudioContext = class extends (window.AudioContext || window.webkitAudioContext) {
          ready = false;
          get state() { return this.ready ? 'running' : 'suspended'; }
          resume() {
            return new Promise(resolve => {
              window.releaseAudio = () => { this.ready = true; resolve(); };
            });
          }
          createGain() {
            const node = super.createGain();
            node.connect = () => {};
            return node;
          }
          createOscillator() {
            window.tones.push(this.state);
            return super.createOscillator();
          }
        };
      });
      await page.goto(host + '?example=game-night', { waitUntil:'domcontentloaded' });
      const replay = page.locator('[data-stage-replay]:enabled');
      await replay.waitFor();
      const result = await page.locator('[data-result]').textContent();
      if (width < 500) await replay.tap();
      else await replay.press('Enter');
      await page.waitForFunction(() => window.releaseAudio && document.querySelector('[data-stage-replay]:enabled'));
      assert.equal(await page.locator('[data-result]').textContent(), result);
      if (mute) await page.locator('[data-mute]').evaluate(el => el.click());
      await page.evaluate(() => window.releaseAudio());
      const tones = await page.evaluate(() => window.tones);
      console.log({ width, mute, tones: tones.length });
      assert.deepEqual(errors, []);
      assert.deepEqual(tones, mute ? [] : Array(7).fill('running'));
      await page.close();
    }
  } finally { await browser.close(); }
}
