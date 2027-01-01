import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2] || "http://127.0.0.1:4321").origin;
for (const [engine, width] of [
  [chromium, 1440],
  [webkit, 390],
]) {
  const browser = await engine.launch(
    engine === chromium
      ? { channel: "chrome" }
      : { executablePath: process.env.WEBKIT_PATH },
  );
  try {
    for (const fail of [false, true]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        reducedMotion: "reduce",
        hasTouch: width === 390,
      });
      page.setDefaultTimeout(15000);
      const release = Promise.withResolvers();
      await page.route(
        (url) =>
          url.origin === origin &&
          url.pathname === "/share" &&
          url.searchParams.has("after"),
        async (route) => {
          await release.promise;
          if (fail) return route.abort();
          return route.continue();
        },
      );
      await page.goto(origin + "/share", { waitUntil: "domcontentloaded" });
      await page.locator("[data-density]").waitFor();
      const cards = page.locator("[data-artwork-grid] [data-artwork-open]");
      const count = await cards.count();
      assert(count > 1);
      const last = cards.nth(count - 1);
      const href = await last.evaluate((el) => el.href);
      const dialog = page.locator("[data-gallery-dialog][open]");
      const move = (dir) =>
        width === 390
          ? dialog.locator("[data-gallery-" + dir + "]").tap()
          : page.keyboard.press(dir === "prev" ? "ArrowLeft" : "ArrowRight");
      await last.click();
      await dialog.waitFor();
      await move("next");
      await page
        .locator("[data-artwork-status][data-skeleton]")
        .waitFor({ state: "attached" });
      await move("prev");
      assert.notEqual(page.url(), href);
      await move("next");
      assert.equal(page.url(), href);
      await dialog.locator("[data-gallery-piece]").waitFor();
      release.resolve();
      await page
        .locator("[data-artwork-status][data-skeleton]")
        .waitFor({ state: "detached" });
      console.log(width, fail ? "failed page" : "loaded page", {
        retained: page.url() === href,
        retry: await dialog.getByText("Continue to the next page").count(),
      });
      assert.equal(page.url(), href);
      assert.equal(
        await dialog.getByText("Continue to the next page").count(),
        0,
      );
      if (process.env.REVIEW)
        await page.screenshot({
          path: process.env.REVIEW + "/gallery-" + width + "-" + fail + ".jpg",
        });
      if (fail) {
        await move("next");
        await dialog.getByText("Continue to the next page").waitFor();
        await move("next");
        await page
          .locator("[data-artwork-status][data-skeleton]")
          .waitFor({ state: "detached" });
        assert.equal(
          await dialog.getByText("Continue to the next page").count(),
          1,
        );
      } else {
        await move("next");
        assert.equal(
          page.url(),
          await cards.nth(count).evaluate((el) => el.href),
        );
        await dialog.locator("[data-gallery-piece]").waitFor();
      }
      await page.goBack({ waitUntil: "commit" });
      await page.waitForFunction(() =>
        document.activeElement?.matches("[data-artwork-open]"),
      );
      assert(await last.evaluate((node) => node === document.activeElement));
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
