import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import config from "../config/display-cabinet.json" with { type: "json" };
const origin = new URL(process.argv[2] ?? "http://localhost:4976").origin;
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
const url = origin + config.path;
try {
  for (const width of [1363, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 936 },
      reducedMotion: width === 1363 ? "no-preference" : "reduce",
      serviceWorkers: "block",
    });
    await page.routeWebSocket("**/*", () => {});
    await page.route("**/*", (r) =>
      r.request().method() === "GET" &&
      r
        .request()
        .url()
        .startsWith(origin + "/")
        ? r.continue()
        : r.abort(),
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const scripts = [];
    page.on("request", (r) => {
      if (r.resourceType() === "script") scripts.push(r.url());
    });
    await page.goto(origin + "/learn", { waitUntil: "domcontentloaded" });
    assert(!scripts.some((s) => /cabinet-scene|three[.-]/.test(s)));
    await page.goto(url + "?view=gallery");
    assert.equal(await page.locator("[data-world]").count(), 0);
    assert(!scripts.some((s) => /cabinet-scene|three[.-]/.test(s)));
    await page.getByRole("link", { name: "View room", exact: true }).click();
    const canvas = page.locator("[data-world] canvas[data-ready]");
    await canvas.waitFor({ state: "visible" });
    const ids = await page
      .locator("[data-item]")
      .evaluateAll((links) => links.map((a) => a.dataset.item));
    assert.equal(ids.length, 3);
    const rect = await canvas.boundingBox();
    assert(rect.width <= width);
    if (process.env.CAPTURE_DIR)
      await canvas.screenshot({
        path: process.env.CAPTURE_DIR + "/cabinet-" + width + ".png",
      });
    await canvas.click({
      position: {
        x: rect.width * (width === 390 ? 0.3 : 0.18),
        y: rect.height * (width === 390 ? 0.63 : 0.4),
      },
    });
    await page.waitForURL("**exhibit=" + ids[1] + "*");
    await canvas.waitFor();
    await page.locator(".piece .button").waitFor();
    assert.equal(await page.locator(".piece img").isVisible(), false);
    await canvas.evaluate((el) => {
      const gl = el.getContext("webgl2");
      const ext = gl.getExtension("WEBGL_lose_context");
      if (!ext) throw Error("Context loss unsupported");
      ext.loseContext();
    });
    await page.getByText(/3D view unavailable/).waitFor();
    assert.equal(await page.locator(".piece img").isVisible(), true);
    await page.goBack();
    await page.waitForFunction(
      (id) => document.activeElement?.dataset.item === id,
      ids[1],
      { timeout: 10000 },
    );
    await page.locator("[data-item]").first().press("Enter");
    await page.waitForURL("**exhibit=" + ids[0] + "*");
    assert.equal(
      await page.locator(".piece .button").getAttribute("href"),
      "https://spin.loftwah.com/?preset=dinner",
    );
    await page.goBack();
    await page.locator("[data-work]").first().press("Enter");
    await page.waitForURL("**exhibit=" + ids[0] + "*");
    await page.goBack();
    await page.waitForFunction(
      (id) => document.activeElement?.dataset.work === id,
      ids[0],
      { timeout: 10000 },
    );
    assert.deepEqual(errors, []);
    console.log(
      width,
      "room, object selection, context loss, fallback, focus return, keyboard and destination passed",
    );
    await page.close();
  }
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.route("**/*", (r) =>
    r.request().method() === "GET" &&
    r
      .request()
      .url()
      .startsWith(origin + "/")
      ? r.continue()
      : r.abort(),
  );
  await plain.goto(url);
  await plain.locator("a[data-work]").first().click();
  const artwork = plain.locator(".piece img");
  await artwork.waitFor({ state: "visible" });
  await plain.waitForLoadState("load");
  assert.ok(await artwork.evaluate((img) => img.complete && img.naturalWidth > 0));
  console.log("No-JavaScript detail passed");
} finally {
  await browser.close();
}
