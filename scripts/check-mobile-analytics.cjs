const assert = require("node:assert/strict");
const origin = process.argv[2] || "http://127.0.0.1:4321";

async function check() {
  const { launchLayoutBrowser } = await import("./lib/playwright.mjs");
  const browser = await launchLayoutBrowser();
  try {
    const page = await browser.newPage({ isMobile: true, hasTouch: true });
    const widths = [320, 375, 390, 430, 650, 768, 1440];
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".home-case");
    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });
      const inset = await page.locator(".home-case").evaluate((card) => {
        const style = getComputedStyle(card);
        return Math.min(
          ...["Top", "Right", "Bottom", "Left"].map((side) =>
            parseFloat(style["padding" + side]),
          ),
        );
      });
      assert.ok(inset >= 16, `Founder card at ${width} has ${inset}px padding`);
    }
    await page.goto(new URL("/activity", origin).href, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForSelector(".ex-stage");
    await page.evaluate(() => document.fonts.ready);
    const picker = page.locator(".ex-preset-picker select");
    const links = page.locator(".ex-links-toggle");
    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });
      const mobile = width <= 650;
      assert.equal(await picker.isVisible(), mobile);
      assert.equal(await page.locator(".ex-presets").isVisible(), !mobile);
      assert.equal(await links.isVisible(), mobile);
      const overflow = await page.evaluate(() => {
        const elements = [
          document.documentElement,
          ...document.querySelectorAll(
            ".ex-stage, .ex-top, .ex-tools, .ex-open, .ex-player, .ex-summary",
          ),
        ];
        return elements
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className || el.tagName);
      });
      if (mobile)
        assert.deepEqual(overflow, [], `${width}px overflow in ${overflow}`);
      if (width === 390) {
        const plot = await page.locator(".ex-grid").boundingBox();
        assert.ok(
          plot.y + plot.height <= 844,
          "Chart should fit the first screen",
        );
        await links.click();
        await page.waitForSelector("#analytics-links a");
        await links.click();
        await picker.selectOption("Apps");
        await page.waitForSelector(
          '.ex-presets button[aria-pressed=true]:has-text("Apps")',
          { state: "attached" },
        );
        await picker.selectOption("Highlights");
        await page
          .locator(".ex-sections button", { hasText: "Daily data" })
          .click();
        const date = page.locator("section .ex-table tbody th").first();
        assert.equal(
          await date.evaluate((el) => getComputedStyle(el).position),
          "sticky",
        );
        await page
          .locator(".ex-sections button", { hasText: "Measures" })
          .click();
      }
      console.log(width, "passed");
    }
  } finally {
    await browser.close();
  }
}
check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
