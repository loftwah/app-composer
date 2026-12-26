import assert from "node:assert/strict";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const origin = process.argv[2];
const target =
  "https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/resources";
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    await page.route("**/*", (route) =>
      route.request().method() === "GET" ? route.continue() : route.abort(),
    );
    for (const route of ["ready", "init"]) {
      for (const query of [
        "&workspace=winter-team",
        "&workspace=winter-team&workspace=other-team",
        "",
        "&workspace=bad",
      ]) {
        const response = await page.goto(
          origin + "/" + route + "?profile=platform" + query,
          { waitUntil: "domcontentloaded" },
        );
        assert.equal(response.status(), 200);
        const link = page.locator('main a[href*="#service-ownership"]');
        if (query && query !== "&workspace=winter-team") {
          assert.equal(await link.count(), 0);
          continue;
        }
        assert.equal(await link.count(), 1);
        assert.equal(
          await link.getAttribute("href"),
          target +
            (query ? "?workspace=winter-team" : "") +
            "#service-ownership",
        );
        await page.evaluate(() => document.fonts.ready);
        await link.focus();
        assert(await link.evaluate((el) => el === document.activeElement));
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        if (query && process.argv[3])
          await link
            .locator("xpath=../..")
            .screenshot({
              path: process.argv[3] + "/" + route + width + ".png",
            });
      }
      console.log(
        width,
        route,
        "selected, missing, invalid and repeated workspace checked",
      );
    }
  } finally {
    await browser.close();
  }
}
