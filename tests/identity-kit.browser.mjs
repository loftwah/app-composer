import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { defaults, reopen } from "../src/lib/identity-kit.mjs";

const origin = new URL(process.argv[2] || "http://127.0.0.1:4321").origin;
const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [
  [chromium, 1280],
  [webkit, 390],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      isMobile: width < 500,
      hasTouch: width < 500,
      serviceWorkers: "block",
    });
    const kit = page.locator("[data-sleeve-kit]");
    const title = kit.locator('[data-key="title"]');
    const status = kit.locator("[data-status]");
    const downloads = [];
    page.on("download", (file) => downloads.push(file));
    await page.route("**/*", (route) => {
      const request = route.request();
      return request.method() === "GET" &&
        new URL(request.url()).origin === origin
        ? route.continue()
        : route.abort();
    });
    await page.goto(origin + "/share/compare/identity");
    await kit
      .locator("[data-digest]")
      .filter({ hasText: /[a-f0-9]{64}/ })
      .waitFor({ state: "attached" });
    await kit.locator(".sk-device summary").click();
    await title.fill("First take");
    async function delayExport() {
      const pending = Promise.withResolvers();
      const mark = "**/brand/studies/cue.svg";
      const hold = (route) =>
        route.request().resourceType() === "fetch"
          ? pending.resolve(route)
          : route.fallback();
      await page.route(mark, hold);
      await kit.locator("[data-save]").click();
      const timeout = setTimeout(
        () => pending.reject(Error("No export fetch")),
        5000,
      );
      try {
        return await pending.promise;
      } finally {
        clearTimeout(timeout);
        await page.unroute(mark, hold);
      }
    }

    const pending = await delayExport();
    await kit.locator("[data-keep]").click();
    await status.filter({ hasText: "Draft saved" }).waitFor();
    const downloading = page.waitForEvent("download", { timeout: 4000 });
    await pending.continue();
    const svg = await readFile(await (await downloading).path(), "utf8");
    const read = (path) =>
      readFile(new URL("../public" + path, import.meta.url));
    assert.deepEqual(await reopen(svg, read), {
      ...defaults,
      title: "First take",
    });

    const old = await delayExport();
    await title.fill("New take");
    const received = page.waitForResponse(
      (res) => res.request() === old.request(),
    );
    await old.continue();
    await (await received).finished();
    await page.waitForLoadState("networkidle");
    assert.equal(downloads.length, 1);
    assert.equal(await title.inputValue(), "New take");
    assert.equal(await status.textContent(), "");
    console.log(
      engine.name(),
      width,
      "kept draft and downloaded SVG, cancelled outdated export",
    );
  } finally {
    await browser.close();
  }
}
