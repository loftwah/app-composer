import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
try {
  const host = process.argv[2] ?? 'http://127.0.0.1:4563/spin';
  for (const [width, platform, ua] of [[320, 'ios', 'iPhone'], [375, 'android', 'Android'], [390, 'ios', 'iPad'], [1280, 'desktop', 'Linux']]) {
    const page = await browser.newPage({ viewport: { width, height: 780 }, userAgent: 'Mozilla/5.0 ' + ua });
    page.setDefaultTimeout(8000);
    await page.goto(host, { waitUntil: 'domcontentloaded' });
    assert.match(await page.title(), /Spin by Maestro/);
    const trigger = page.getByRole('button', { name: 'How to install Spin' });
    await trigger.click();
    const dialog = page.locator('#spin-install');
    assert.equal(await dialog.locator('details[open]').getAttribute('data-platform'), platform);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.keyboard.press('Escape');
    assert.ok(await dialog.isHidden());
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = async () => { window.promptCount = (window.promptCount || 0) + 1; };
      window.dispatchEvent(event);
    });
    await trigger.click();
    await dialog.locator('[data-install-now]').click();
    assert.equal(await page.evaluate(() => window.promptCount), 1);
    assert.ok(await dialog.locator('[data-install-now]').isHidden());
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    assert.ok(await trigger.isHidden() && await dialog.isHidden());
    await page.close();
    console.log(width, platform, 'passed');
  }
} finally { await browser.close(); }
