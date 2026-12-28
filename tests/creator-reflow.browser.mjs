import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2]);
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      reducedMotion: "reduce",
      viewport: { width: 320, height: 720 },
    });
    for (const [path, selector] of [
      ["/share", ".gallery-caption"],
      ["/share/compare/palette", ".bench-swatches"],
      ["/spin", ".drum-controls"],
    ]) {
      await page.goto(new URL(path, origin).href, {
        waitUntil: "domcontentloaded",
      });
      const subject = page.locator(selector).first();
      await subject.waitFor();
      await page.evaluate(async () => {
        document.documentElement.style.fontSize = "200%";
        await document.fonts.ready;
      });
      await subject.scrollIntoViewIfNeeded();
      await page.waitForFunction(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      );
      if (path === "/share") {
        await page.waitForFunction(
          () => document.querySelector(".gallery-tile").offsetWidth > 180,
        );
        assert((await page.locator(".gallery-thumbnail").first().boundingBox()).y < 490);
        await page.click(".gallery-filter-menu summary");
        for (const width of [320, 390, 881, 900, 1024]) {
          await page.setViewportSize({ width, height: 720 });
          for (const control of [".gallery-search input", "#gallery-project"]) {
            const rect = await page.locator(control).boundingBox();
            assert(
              rect && rect.width >= 90 && rect.x + rect.width <= width + 1,
              control + " at " + width + "px " + JSON.stringify(rect),
            );
          }
        }
        await page.setViewportSize({ width: 320, height: 720 });
        await page.click(".gallery-filter-menu summary");
        const filters = page.locator(".gallery-filter-menu summary");
        await filters.press("Enter");
        await page.locator("#gallery-sort").waitFor();
        await page.locator("#gallery-sort").focus();
        assert(
          await page
            .locator("#gallery-sort")
            .evaluate(
              (el) =>
                el === document.activeElement &&
                el.getBoundingClientRect().right <= innerWidth,
            ),
        );
        await filters.press("Enter");
        await page.locator("#gallery-sort").waitFor({ state: "hidden" });
      }
      if (path === "/spin") {
        const sound = await page
          .locator("[data-win-choice]:visible")
          .boundingBox();
        assert(sound && sound.width >= 120, JSON.stringify(sound));
      }
      const edges = await subject.evaluate((el) =>
        [...el.children].map((child) => {
          const { left, right } = child.getBoundingClientRect();
          return left >= -1 && right <= innerWidth + 1;
        }),
      );
      assert(edges.length && edges.every(Boolean), path);
      console.log(engine.name(), path, "reflows at 320px with doubled text");
    }
  } finally {
    await browser.close();
  }
}
