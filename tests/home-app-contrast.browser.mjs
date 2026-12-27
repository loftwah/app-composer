import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

function luminance(color) {
  const [r, g, b] = color.match(/[\d.]+/g).map((value) => {
    const channel = Number(value) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const { webkit, chromium, devices } = await loadPlaywright();
for (const mobile of [true, false]) {
  const browser = mobile
    ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
    : await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      ...(mobile ? devices["iPhone 13"] : {}),
      colorScheme: "dark",
      reducedMotion: "reduce",
    });
    await page.goto(process.argv[2], { waitUntil: "domcontentloaded" });
    const panel = page.locator(".campaign-apps");
    await panel.scrollIntoViewIfNeeded();
    for (const theme of ["dark", "light"]) {
      if (theme === "light") await page.locator("#theme-toggle").click();
      await panel.scrollIntoViewIfNeeded();
      await page.waitForTimeout(350);
      assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
      const result = await panel.evaluate((nav) => {
        const ink = getComputedStyle(nav).color;
        const mismatches = [...nav.querySelectorAll("a, span, strong, svg")]
          .filter((el) => getComputedStyle(el).color !== ink)
          .map((el) => el.closest("a").textContent);
        return { ink, background: getComputedStyle(nav).backgroundColor, mismatches };
      });
      const [low, high] = [result.ink, result.background].map(luminance).sort((a, b) => a - b);
      const ratio = (high + 0.05) / (low + 0.05);
      console.log(mobile ? "phone" : "desktop", theme, ratio.toFixed(2));
      assert(ratio >= 4.5);
      assert.equal(await panel.locator("a").count(), 4);
      assert.deepEqual(result.mismatches, []);
    }
  } finally {
    await browser.close();
  }
}
