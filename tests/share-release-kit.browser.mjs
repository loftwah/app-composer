import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { unzip } from "../lib/launch-kit/archive.mjs";
const { chromium, webkit } = await loadPlaywright();
const [origin, output] = process.argv.slice(2);
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(11000);
    await page.route("**/*", (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    for (const project of ["spin", "loftwah-pro-bodyboarding"]) {
      const spin = project === "spin";
      const url =
        origin +
        "/share/library?source=published&has=kit&project=" +
        project +
        "&kind=video";
      await page.goto(url, { waitUntil: "domcontentloaded" });
      const record = (
        await (await page.request.get(url + "&format=json")).json()
      ).items[0];
      assert(record.release);
      await page.locator(".related").first().click();
      await page.waitForURL(origin + record.release.review);
      await page.locator("#release[open]").waitFor();
      await page.locator("#release").evaluate((n) => n.scrollIntoView());
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (output)
        await page.screenshot({
          path:
            output +
            "/share-kit-" +
            (spin ? "spin" : "film") +
            "-" +
            width +
            ".png",
        });
      assert.equal(
        await page.locator("#release .pictures img").count(),
        spin ? 4 : 1,
      );
      const manifest = await page.request.get(origin + record.release.manifest);
      assert.match(manifest.headers()["cache-control"], /no-store/);
      const pending = page.waitForEvent("download");
      await page.locator("#release a[download]").click();
      const files = unzip(readFileSync(await (await pending).path()));
      assert.deepEqual(
        JSON.parse(new TextDecoder().decode(files.get("manifest.json"))),
        await manifest.json(),
      );
      assert.equal(files.size, spin ? 9 : 2);
      console.log(width, project, files.size);
    }
  } finally {
    await browser.close();
  }
}
