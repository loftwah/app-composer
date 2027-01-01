import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import trace from "../src/lib/effect/run-trace.json" with { type: "json" };

const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2] || "http://127.0.0.1:4321").origin;
for (const [engine, width] of [
  [chromium, 1280],
  [webkit, 390],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: () =>
            new Promise((resolve) => {
              window.finishCopy = resolve;
            }),
        },
      });
    });
    await page.goto(origin + "/effect", { waitUntil: "domcontentloaded" });
    const demo = page.locator(".effect-demo");
    await demo.scrollIntoViewIfNeeded();
    await page.waitForSelector("astro-island:not([ssr]) .effect-demo");
    const button = demo.locator(".effect-controls button").first();
    for (const scenario of trace.scenarios) {
      await demo.locator('input[value="' + scenario.id + '"]').check();
      for (const phase of scenario.phases) await button.click();
      assert.equal(await button.innerText(), "Run again");
      await demo.getByText("Copy run summary", { exact: true }).click();
      await button.click();
      assert.match(
        await demo.locator(".effect-progress").innerText(),
        /^Step 1 /,
      );
      for (const phase of scenario.phases.slice(1)) await button.click();
      await page.evaluate(() => window.finishCopy());
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      assert.equal(await demo.locator(".effect-copy-status").innerText(), "");
      assert(
        !(await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )),
      );
    }
    console.log(width, trace.scenarios.length, "scenarios passed");
  } finally {
    await browser.close();
  }
}
