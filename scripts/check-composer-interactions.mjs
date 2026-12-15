import assert from 'node:assert/strict';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.argv[2] ?? 'http://127.0.0.1:4486';

for (const [engine, width] of [[chromium, 1366], [webkit, 390]]) {
  const browser = await engine.launch();
  try {
    const phone = width < 600;
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: phone });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    const press = selector => phone ? page.tap(selector) : page.click(selector);
    const visit = async path => {
      const response = await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded', timeout: 40000 });
      assert.ok(response.ok(), path + ' ' + response.status());
      console.log(engine.name(), response.url());
    };
    await visit('/jobs/first-app#try');
    await page.waitForSelector('[data-board-reopen]');
    await page.fill('[data-board-starter] input[name=title]', 'Thursday rehearsal');
    await page.waitForFunction(() => document.querySelector('[data-board-preview]').textContent.includes('Thursday rehearsal'));
    await page.reload();
    await page.waitForFunction(() => document.querySelector('[data-board-starter] input[name=title]').value === 'Thursday rehearsal');

    await visit('/tinnitus-lab/care');
    await press('[data-next]');
    await page.waitForSelector('[data-events] li', { state: 'attached' });
    await press('[data-reset]');
    assert.equal(await page.locator('[data-events] li').count(), 0);

    await page.addInitScript(() => {
      const Native = window.AudioContext;
      window.contexts = [];
      window.tones = 0;
      window.AudioContext = class extends Native {
        constructor(...args) {
          super(...args);
          window.contexts.push(this);
        }
        get state() { return this.interrupted ? 'interrupted' : super.state; }
        resume() { this.interrupted = false; return super.resume(); }
        createOscillator() { window.tones++; return super.createOscillator(); }
      };
    });
    await visit('/spin');
    await page.waitForSelector('[data-spin-now]:enabled');
    const sound = '[data-sound]:visible, [data-mute]:visible';
    const toggle = async () => {
      const button = page.locator(sound).first();
      const next = (await button.getAttribute('aria-pressed')) === 'true' ? 'off' : 'on';
      if (phone) await button.tap();
      else await button.click();
      await page.waitForFunction(value => localStorage.getItem('composer-spin-sound') === value, next);
    };
    await toggle();
    assert.equal(await page.evaluate(() => localStorage.getItem('composer-spin-sound')), 'off');
    await toggle();
    await page.waitForFunction(() => window.tones > 0);
    await toggle();
    await page.evaluate(() => { window.contexts[0].interrupted = true; window.tones = 0; });
    await toggle();
    await page.waitForFunction(() => window.tones > 0 && window.contexts[0].state === 'running');
    await toggle();
    await page.evaluate(() => window.contexts[0].close());
    await toggle();
    await page.waitForFunction(() => window.contexts[1]?.state === 'running');
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'passed', width);
  } finally {
    await browser.close();
  }
}
