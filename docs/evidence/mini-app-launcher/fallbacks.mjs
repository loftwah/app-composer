import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";
const base = "https://composer.loftwah.com";
const locks = {
  guestbook: "ddd273e415a1611c44cfea5e4c342119ffb377d5",
  showcase: "3ea549f076e13039ed0d311a298eb2b03ca3a2fb",
};
const results = [];
for (const [name, engine] of Object.entries({ chromium, webkit })) {
  const browser = await engine.launch();
  try {
    for (const [app, expected] of Object.entries(locks)) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        colorScheme: "light",
        reducedMotion: "reduce",
        forcedColors: name === "chromium" ? "active" : "none",
      });
      const source = await page.request
        .get(base + "/" + app + "/build.json")
        .then((response) => response.json());
      const standalone = await page.request
        .get("https://" + app + ".loftwah.com/build.json")
        .then((response) => response.json());
      assert.equal(source.revision, expected);
      assert.equal(standalone.revision, expected);
      await page.goto(base + "/" + app + "/", {
        waitUntil: "domcontentloaded",
      });
      const launcher = page.locator("[data-open-apps]").first();
      const dialog = page.locator("#app-navigation[open]");
      await launcher.click();
      await dialog.waitFor();
      assert(
        await dialog
          .locator("[data-close-apps]")
          .evaluate((node) => node === document.activeElement),
      );
      const conditions = await dialog.evaluate((node) => ({
        forced: matchMedia("(forced-colors: active)").matches,
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        searchName: node.querySelector("label")?.innerText,
        overflow: document.documentElement.scrollWidth > innerWidth,
        contrastBorder: getComputedStyle(node).borderTopColor,
      }));
      assert(conditions.reduced);
      assert.equal(conditions.overflow, false);
      if (name === "chromium") assert(conditions.forced);
      await page.keyboard.press("Escape");
      assert.equal(await dialog.count(), 0);
      assert(
        await launcher.evaluate((node) => node === document.activeElement),
      );
      let actual;
      if (app === "showcase") {
        const search = page.locator("#gallery-search");
        await search.fill("qxqpnmnonexistent");
        assert(await page.locator("#gallery-empty").isVisible());
        await search.fill("LoftwahFM");
        assert.match(
          await page.locator("#gallery-count").innerText(),
          /^1 of /,
        );
        const solid = page.locator("button[data-collection-solid]");
        await solid.click();
        assert.equal(await solid.getAttribute("aria-pressed"), "true");
        await page.reload({ waitUntil: "domcontentloaded" });
        assert.equal(await solid.getAttribute("aria-pressed"), "true");
        actual = "Collection search returned 0 then 1. Solid survived reload.";
      } else {
        const card = page
          .locator('a[href*="/item/faf5889d-69f1-47d9-8e78-a51ac7218aa1"]')
          .first();
        await card.click();
        assert.match(await page.title(), /fictional demo postcard/i);
        await page.waitForFunction(
          () =>
            document.querySelector("img.detail-media")?.naturalWidth === 1200,
        );
        const image = await page
          .locator("img.detail-media")
          .evaluate((node) => node.currentSrc);
        assert(image && new URL(image).pathname.startsWith("/guestbook/"));
        const imageResult = await page.request.get(image);
        assert.equal(imageResult.status(), 200);
        assert.match(imageResult.headers()["content-type"], /^image\//);
        actual =
          "The public fictional postcard and its mounted image both opened.";
      }
      results.push({
        app,
        name,
        source: source.revision,
        standalone: standalone.revision,
        conditions,
        actual,
      });
      await page.close();
    }
  } finally {
    await browser.close();
    await writeFile(
      new URL("fallbacks.json", import.meta.url),
      JSON.stringify(results, null, 2) + "\n",
    );
  }
}
