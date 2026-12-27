import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.voices = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.voices++;
      return start.apply(this, args);
    };
  });
  await page.goto(process.argv[2] || "https://spin.loftwah.com/?sp16=1");
  await page.locator("#sp16 [data-do=play]").click();
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now();
  const minutes = Number(process.env.MINUTES ?? 30);
  let prev = 0;
  for (let i = 0; i < minutes; i++) {
    await page.locator("#sp-kit").selectOption(String((i * 7) % 50));
    await wait(60000);
    const voices = await page.evaluate(() => window.voices);
    console.log({
      seconds: Math.round((Date.now() - start) / 1000),
      voices,
      ...(await cdp.send("Runtime.getHeapUsage")),
      ...(await cdp.send("Memory.getDOMCounters")),
    });
    assert.ok(voices > prev);
    prev = voices;
    assert.deepEqual(errors, []);
  }
} finally {
  await browser.close();
}
