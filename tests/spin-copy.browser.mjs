import assert from "node:assert/strict";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const url = process.argv[2] || "http://localhost:4321/spin?example=game-night";

for (const [engine, width] of [[webkit, 390], [chromium, 320], [chromium, 1440]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      isMobile: width < 500,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(7000);
    await page.addInitScript(() => {
      window.attempts = [];
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: value => new Promise((resolve, reject) =>
          window.attempts.push({ value, resolve, reject })) },
      });
    });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const copy = page.locator("[data-fast-copy]");
    const click = () => width < 500 ? copy.tap() : copy.click();
    await click();
    await page.evaluate(() => window.attempts[0].reject());
    const link = page.locator("[data-share-url]");
    await link.waitFor();
    assert(await link.evaluate(field =>
      document.activeElement === field &&
      field.value === window.attempts[0].value &&
      field.selectionStart === 0 && field.selectionEnd === field.value.length));
    assert.match(await page.locator("[data-share-feedback]").textContent(), /Link selected/);
    if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE + width + ".png" });
    await page.keyboard.press("Escape");
    await click();
    await click();
    await page.evaluate(() => window.attempts[2].resolve());
    await page.evaluate(() => window.attempts[1].reject());
    assert.equal(await page.locator("[data-share-dialog]").isVisible(), false);
    assert.match(await copy.textContent(), /Copied!/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    console.log(width, "denied write selected the exact link, later success survived stale rejection");
  } finally {
    await browser.close();
  }
}
