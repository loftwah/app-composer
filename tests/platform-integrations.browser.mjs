import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium, webkit } = await loadPlaywright();
const origin = process.argv[2] || "http://127.0.0.1:4321";
const folder = process.argv[3] || "output/playwright/integrations";
await mkdir(folder, { recursive: true });
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    for (const [width, theme] of [
      [1440, "dark"],
      [390, "light"],
      [320, "dark"],
      [1440, "light"],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      const name = engine.name() + "-" + width + "-" + theme;
      await page.addInitScript(
        (value) => localStorage.setItem("composer-theme", value),
        theme,
      );
      await page.goto(origin + "/platform#integrations", {
        waitUntil: "domcontentloaded",
      });
      const link = page.locator('a[href="/platform/integrations"]');
      await link.focus();
      await link.press("Enter");
      await page.waitForURL("**/platform/integrations");
      await page.locator(".connections").waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      assert.equal(await page.locator("#results tbody tr").count(), 8);
      assert.equal(await page.locator("#signals tbody tr").count(), 4);
      assert.equal(await page.locator(".connections article").count(), 14);
      const summary = page.locator(".connections summary");
      await summary.focus();
      await summary.press("Enter");
      assert(
        await page.locator(".connections details code").first().isVisible(),
      );
      assert(
        await summary.evaluate(
          (el) =>
            el.matches(":focus-visible") &&
            getComputedStyle(el).outlineStyle !== "none",
        ),
      );
      await page.locator("#results").evaluate((el) => el.scrollIntoView());
      await page.screenshot({ path: folder + "/" + name + ".png" });
      await page
        .locator(".connections details")
        .screenshot({ path: folder + "/" + name + "-receipt.png" });
      const failures = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            ".connections th,.connections td,.connections article, .connections details,html",
          ),
        )
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.tagName),
      );
      assert.deepEqual(failures, []);
      await page.locator('a[href="#splunk"]').press("Enter");
      await page.waitForURL("**/platform/integrations#splunk");
      assert(
        await page
          .locator("#splunk")
          .evaluate((el) => el === document.activeElement),
      );
      await page.screenshot({ path: folder + "/" + name + "-source.png" });
      console.log(name, "passed");
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
