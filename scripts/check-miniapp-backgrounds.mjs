// Run with PLAYWRIGHT_MODULE pointing to an installed Playwright entry point.
import assert from "node:assert/strict";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
// WebKit can omit prefers-reduced-transparency entirely. The layout still applies.
const engine = process.argv[2] ?? "chromium";
assert.ok(["chromium", "webkit"].includes(engine));
const browser = await (engine === "webkit" ? webkit : chromium).launch();
const targets = [
  "maestro.loftwah.com/apps",
  "ai.loftwah.com",
  "showcase.loftwah.com",
  "guestbook.loftwah.com",
  "ready.loftwah.com",
  "share.loftwah.com",
  "paperwork.loftwah.com",
  "composer-launch-kit.loftwah.workers.dev",
  "ldraw.loftwah.com",
  "composer.loftwah.com/showcase/",
  "composer.loftwah.com/guestbook/",
];

try {
  for (const target of targets) {
    const page = await browser.newPage();
    try {
      const response = await page.goto("https://" + target);
      assert.ok(response.ok(), String(response.status()));
      const surface = page.locator(
        target.startsWith("ldraw.") ? ".workspace" : "body",
      );
      for (const width of [320, 390, 768, 1024, 1400]) {
        const bases = new Set();
        await page.setViewportSize({ width, height: 844 });
        for (const theme of ["dark", "light"]) {
          await page.evaluate(async (value) => {
            document.documentElement.dataset.theme = value;
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          }, theme);
          const { image, repeat, base } = await surface.evaluate((element) => {
            const style = getComputedStyle(element);
            return {
              image: style.backgroundImage,
              repeat: style.backgroundRepeat,
              base: style.backgroundColor,
            };
          });
          assert.ok(
            repeat.split(", ").every((value) => value === "no-repeat"),
            repeat,
          );
          // The top layer must reach the solid page colour before the bottom edge.
          const fade = image.split(/\), (?=radial-gradient|url)/)[0];
          assert.ok(
            fade.startsWith("linear-gradient(") && fade.includes(base),
            image,
          );
          assert.ok(!base.startsWith("rgba("), base);
          bases.add(base);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          );
          assert.ok(
            overflow <= 1,
            theme + " at " + width + "px overflows by " + overflow + "px",
          );
        }
        assert.equal(bases.size, 2, "The background must follow the theme");
      }
      console.log("Passed", target);
    } catch (error) {
      console.error(target, error.message);
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
