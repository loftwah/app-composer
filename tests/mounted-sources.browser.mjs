import assert from "node:assert/strict";
import { mountedApps } from "../src/lib/composition.ts";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = new URL(process.argv[2]).origin;
const live = origin === "https://composer.loftwah.com";

for (const [engine, width] of [[webkit,390], [chromium,320], [chromium,1440]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 840 }, isMobile: width < 500, hasTouch: width < 500,
    });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.goto(origin + "/release#sources");
    for (const app of mountedApps) {
      const card = page.locator('[data-source="' + app.id + '"]');
      assert.match(await card.innerText(), /Tracked branch main/);
      assert.equal(await card.locator("[data-source-review] time").count(), 1);
      const button = card.getByRole("button", {name: "Check mounted build"});
      const status = card.getByRole("status");
      const endpoint = origin + app.route + "/build.json";
      assert.equal(await card.locator("[data-mounted-build]").getAttribute("href"), app.route + "/build.json");
      assert.equal(await card.getByRole("link", {name:app.commit}).getAttribute("href"), app.repository + "/commit/" + app.commit);
      if (!live) {
        // Local dev has no service bindings. Confirm failure, drift, then recovery.
        for (const [response, text] of [
          [{ status:503 }, "Couldn’t verify"],
          [{ json:{app:"other",revision:app.commit} }, "Couldn’t verify"],
          [{ json:{app:app.id,revision:"1".repeat(40)} }, "Different revision"],
        ]) {
          await page.route(endpoint, route => route.fulfill(response), {times:1});
          await button.click();
          await status.filter({hasText:text}).waitFor();
        }
        await page.route(endpoint, route => route.fulfill({json:{app:app.id,revision:app.commit}}), {times:1});
      }
      await button.press("Enter");
      await status.filter({hasText:"matches this commit"}).waitFor();
    }
    await page.locator("#sources > details:first-of-type summary").press("Enter");
    if (live) {
      await page.getByText("The active release record matches the source pins.").waitFor();
      assert(await page.locator("#sources details li").count() > 0);
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (process.env.REVIEW) await page.locator("#sources").screenshot({path:process.env.REVIEW+width+".jpg"});
    assert.deepEqual(errors, []);
    console.log(width, live ? "live history and mounts" : "simulated mount checks", "passed");
  } finally { await browser.close(); }
}
