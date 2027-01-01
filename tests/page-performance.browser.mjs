import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium, webkit } = await loadPlaywright();
const vendor = "web-vitals-v6.2.3.mjs";
for (const [engine, width] of [
  [chromium, 1280],
  [webkit, 390],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    const errors = [],
      unexpected = [],
      downloads = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(3500);
    let base = "/";
    await page.route("**/*", (route) => {
      const request = route.request(),
        { pathname, origin } = new URL(request.url());
      if (origin === "https://example.test" && request.method() === "GET") {
        if (request.isNavigationRequest())
          return route.fulfill({
            contentType: "text/html",
            body: `<script type="module" src="${base}brand/page-performance.mjs"></script>`,
          });
        const asset = pathname.slice((base + "brand/").length);
        if (
          pathname.startsWith(base + "brand/") &&
          [vendor, "page-performance.mjs", "page-performance.css"].includes(
            asset,
          )
        ) {
          downloads.push(asset);
          return route.fulfill({
            contentType: asset.endsWith(".css")
              ? "text/css"
              : "text/javascript",
            body: readFileSync("public/brand/" + asset),
          });
        }
      }
      unexpected.push(request.method() + " " + pathname);
      return route.abort();
    });
    const open = page.getByRole("button", { name: "Page performance" });
    await page.goto("https://example.test/");
    assert.deepEqual(downloads, ["page-performance.mjs"]);
    assert.equal(await open.count(), 0);
    await page.addInitScript(() => {
      if (location.pathname === "/guestbook/")
        Object.defineProperty(PerformanceObserver, "supportedEntryTypes", {
          value: undefined,
        });
    });
    for (const path of ["/guestbook/", "/showcase/", "/"]) {
      base = path;
      downloads.length = 0;
      await page.goto("https://example.test" + path + "?vitals=1");
      await open.click();
      assert.deepEqual(errors, []);
      const dialog = page.getByRole("dialog");
      assert.equal(
        await dialog.locator("a[data-health]").getAttribute("href"),
        path + "healthz",
      );
      if (path === "/guestbook/") {
        assert.equal(
          await dialog.getByText("Unavailable in this browser").count(),
          3,
        );
        assert(!downloads.includes(vendor));
      }
      if (engine === chromium && path === "/")
        assert(downloads.includes(vendor));
      await dialog.getByRole("button", { name: "Close" }).click();
      await page.waitForFunction(() =>
        document.activeElement?.classList.contains("performance-open"),
      );
      assert.deepEqual(unexpected, []);
      assert.deepEqual(errors, []);
    }
    console.log(
      engine.name(),
      width,
      "opt-in, unavailable measurements, local assets, health links and focus passed",
    );
  } finally {
    await browser.close();
  }
}
