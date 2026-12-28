import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = process.argv[2] ?? "http://localhost:4919";
const route = origin + "/benchmarks/maestro-identity";
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 320],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width, height: 915 },
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    await p.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/")
        ? r.continue()
        : r.abort(),
    );
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(route, { waitUntil: "domcontentloaded" });
    const main = p.locator(".identity");
    await main.getByText("Maestro at 16 pixels", { exact: true }).waitFor();
    assert.equal(await main.locator(".samples img").count(), 18);
    await main
      .locator(".samples img")
      .evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())));
    assert.deepEqual(
      await main
        .locator(".strip")
        .first()
        .locator("img")
        .evaluateAll((imgs) =>
          imgs.map((i) => i.getBoundingClientRect().width),
        ),
      [16, 32, 48],
    );
    await main.locator(".samples summary").first().press("Enter");
    await main
      .getByText(/48 pixels at 3:1/)
      .first()
      .waitFor();
    if (process.argv[3])
      await p.screenshot({
        path: process.argv[3] + "/identity-marks-" + width + ".png",
      });
    await main.getByRole("link", { name: "Compare rankings" }).click();
    await main.locator(".ranks summary").first().press("Enter");
    await main
      .locator(".ranks ol")
      .first()
      .getByText(/No choice/)
      .waitFor();
    assert.equal(
      await main.locator(".ranks ol").first().locator("li").count(),
      6,
    );
    await main.getByRole("link", { name: "Check the labels" }).click();
    assert.equal(await main.locator(".items article").count(), 12);
    assert.equal(
      await main.locator(".items strong").filter({ hasText: "Missed" }).count(),
      2,
    );
    for (const img of await main.locator(".items img").all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(async i => { i.loading="eager"; await i.decode(); });
    }
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const res = await p.request.get(route + ".json");
    assert.equal(res.status(), 200);
    const data = await res.json();
    assert.deepEqual(
      data.cases.cases.map((c) => c.order.length),
      [32, 32, 12],
    );
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      width,
      "measured widths, keyboard, 12 labels and receipt passed",
    );
  } finally {
    await browser.close();
  }
}
