import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const origin = new URL(process.argv[2] || "http://127.0.0.1:4321").origin;
const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [[chromium, 320], [webkit, 390], [chromium, 1280]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    const open = path => page.goto(origin + path, { waitUntil: "domcontentloaded" });
    await open("/apps");
    const phone = page.locator('[data-support="phone"]');
    await phone.tap();
    assert.equal(await page.inputValue("#app-device"), "phone");
    assert.equal(await page.locator("[data-app]:visible").count(), Number(await phone.locator("span").last().textContent()));
    await page.fill("#app-search", "ldraw");
    assert.equal(await phone.getAttribute("aria-pressed"), "true");
    await phone.tap();
    assert.equal(await page.inputValue("#app-device"), "");
    await open("/learn");
    await page.locator('[data-stop="quality"]').tap();
    assert.equal(await page.locator(".lesson-bank [aria-current]").getAttribute("data-stop"), "quality");
    await page.locator("#quality [data-observation]").first().check();
    assert.match(await page.innerText('[data-stop="quality"] small'), /1\//);
    await open("/prompts#build");
    const jump = page.locator("#build [data-next-detail]");
    await jump.click();
    assert(await page.locator("#build textarea[aria-required=true]:focus").count());
    await open("/manage");
    const visited = new Set();
    for (let i = 0; i < 2; i++) {
      await page.locator(".site-menu > summary").tap();
      await page.locator(".section-steps:not([hidden])").waitFor();
      if (process.env.REVIEW) await page.screenshot({path: process.env.REVIEW + width + "-" + i + ".jpg"});
      const next = page.locator(".section-steps button").filter({ hasText: "Next →" });
      await next.tap();
      visited.add(await page.innerText("#main h2:focus"));
    }
    assert.equal(visited.size, 2);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    console.log(width, "device totals, lesson notes, required details and successive jumps passed");
  } finally {
    await browser.close();
  }
}
