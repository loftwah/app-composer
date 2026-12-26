import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import report from "../benchmarks/port/receipts/summary.json" with { type: "json" };
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const [origin, out] = process.argv.slice(2);
for (const [engine, width] of [
  [chromium, 1366],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      serviceWorkers: "block",
      colorScheme: width === 320 ? "light" : "dark",
    });
    page.setDefaultTimeout(24000);
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route("**/*", (r) =>
      r.request().method() === "GET" ? r.continue() : r.abort(),
    );
    await page.goto(origin + "/articles", { waitUntil: "domcontentloaded" });
    await page.locator('a[href="/articles/port-fleet"]').first().click();
    await page.waitForSelector("[data-port] [data-rule]:enabled");
    const cover = page.locator('meta[property="og:image"]');
    const src = await cover.getAttribute("content");
    const size = await page.evaluate(
      async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      },
      new URL(new URL(src, page.url()).pathname, page.url()).href,
    );
    assert.deepEqual(size, [1200, 630]);
    const view = page.locator("[data-port]");
    await view.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    if (out) await view.screenshot({ path: out + "/chart-" + width + ".png" });
    for (const seats of [10, 1]) {
      await page.selectOption("[data-seats]", String(seats));
      for (const rule of ["reported", "strict"]) {
        await page.selectOption("[data-rule]", rule);
        const shown = page.locator("[data-group]:visible .result");
        assert.equal(await shown.count(), 6);
        for (const row of report.rows.filter((r) => r.seats === seats)) {
          const numbers = shown
            .and(page.locator('[data-shape="' + row.slug + '"]'))
            .locator(".numbers:visible");
          const n = rule === "strict" ? row.strictPassed : row.passed;
          assert.equal(await numbers.locator("b").innerText(), n + "/" + seats);
          assert.equal(
            await numbers.locator("span").innerText(),
            n
              ? (((row.aiUsd + row.projectedInfraUsd) * 100) / n).toFixed(3) +
                  "¢"
              : "No passes",
          );
        }
      }
    }
    await page.locator(".directory summary").press("Enter");
    assert.equal(await page.locator(".directory li:visible").count(), 26);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await page.getByRole("link", { name: "Benchmarks Studio pack", exact: true }).click();
    const pack = page.locator('#port-fleet-01[data-state="recorded"]');
    await pack.waitFor();
    if (out) await pack.screenshot({ path: out + "/pack-" + width + ".png" });
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      pack.getByText("Download the local run").click(),
    ]);
    const bytes = readFileSync(await dl.path());
    const receipt = JSON.parse(bytes);
    assert.deepEqual(receipt.totals, {
      pass: 33,
      fail: 0,
      blocked: 0,
      checks: 33,
    });
    await page.selectOption("#local-result-suite", "PORT-FLEET-01");
    await page
      .locator("#local-result-file")
      .setInputFiles({
        name: dl.suggestedFilename(),
        mimeType: "application/json",
        buffer: bytes,
      });
    await page.locator("#local-result-keep:enabled").waitFor();
    await page.click("#local-result-keep");
    await page.waitForFunction(() =>
      document
        .querySelector("#local-result-status")
        .textContent.includes("kept"),
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.click("#local-result-open-saved");
    await page
      .locator("#local-result-view")
      .getByText(/port-fleet-01/i)
      .first()
      .waitFor();
    await page.click("#local-result-forget");
    await page.waitForFunction(() =>
      document
        .querySelector("#local-result-status")
        .textContent.includes("removed"),
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(width, "all 24 scores matched, 26 designs, 1200×630 cover");
  } finally {
    await browser.close();
  }
}
