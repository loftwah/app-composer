import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const [base, out] = process.argv.slice(2);
const path = "/share/campaigns/top-nine?placement=x";
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1440],
]) {
  const start = Date.now();
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    const x = [];
    await context.route(/^https?:\/\/([^/]+\.)?(x|twitter)\.com\//, (r) => {
      x.push(r.request().method());
      return r.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(13000);
    const response = await page.goto(base + path, {
      waitUntil: "domcontentloaded",
      timeout: 35000,
    });
    assert.equal(response.status(), 200);
    const draft = page.locator("#campaign-draft");
    const review = page.locator("[data-x-review]");
    const link = page.locator("[data-x-draft]");
    await page.locator("[data-caption-editor] summary").click();
    await page.locator("#campaign-caption").fill("Fixture for local review");
    const text = await draft.inputValue();
    const url = new URL(text.trim().split("\n").at(-1));
    assert.equal(url.searchParams.get("utm_source"), "x");
    await review.locator("summary").first().click();
    await review.locator("input[type=number]").fill("30");
    assert.match(
      await review.locator("[data-x-quote]").textContent(),
      /US\$6\.00/,
    );
    const other = review.locator("select");
    for (const reason of [
      "budget",
      "credit",
      "401",
      "403",
      "429",
      "review",
      "expired",
      "unknown",
      "timeout",
    ]) {
      await other.selectOption(reason);
      const ambiguous = ["unknown", "timeout"].includes(reason);
      assert.equal(await link.isVisible(), !ambiguous);
      if (ambiguous) await page.locator("[data-x-checked]").click();
      assert.equal(await draft.inputValue(), text);
      assert.equal(
        new URL(await link.getAttribute("href")).searchParams.get("text"),
        text,
      );
    }
    const panel = review.locator("[data-x-counts]");
    await panel.locator("summary").click();
    const [template] = await Promise.all([
      page.waitForEvent("download"),
      panel.locator("a").click(),
    ]);
    const csv = (await readFile(await template.path(), "utf8"))
      .replaceAll("YYYY-MM-DD", "2026-01-01")
      .replace("COUNT", "5")
      .replace("COUNT", "3");
    const report = panel.locator("[data-x-report]");
    const choose = (content) =>
      panel
        .locator("input")
        .setInputFiles({
          name: "fictional.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(content),
        });
    await choose(csv);
    await report.getByText(/Clicks 5 · Page loads 3/).waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (out)
      await review.screenshot({ path: out + "/review-" + width + ".png" });
    await choose(csv.replaceAll(",x,", ",other,"));
    await report.getByText(/Check row 2/).waitFor();
    await panel.locator("button").click();
    assert.equal(await report.textContent(), "");
    const save = page.locator("[data-x-save]");
    await page.route(
      "**/api/share-artwork-download?*",
      (r) => r.fulfill({ status: 503, body: "Unavailable" }),
      { times: 1 },
    );
    await save.click();
    await page
      .locator("[data-x-media]")
      .getByText(/still here/)
      .waitFor();
    assert.equal(await draft.inputValue(), text);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      save.click(),
    ]);
    const bytes = await readFile(await download.path());
    assert(bytes.length > 1000);
    assert.equal(await draft.inputValue(), text);
    assert.match(
      await page.locator("[data-x-state]").textContent(),
      /unconfirmed/,
    );
    if (width === 1440) {
      // Measure a real QA navigation and read it back as a private aggregate.
      // This never leaves the first-party domains or implies organic traffic.
      assert.equal(await page.locator(".campaign-header .button").getAttribute("href"), "https://composer.loftwah.com/top-nine");
      await page.locator("[data-campaign-record] summary").click();
      const action = page.locator("[data-test-placement]");
      assert.equal(await action.getAttribute("href"), url.href);
      assert.equal(
        url.origin + url.pathname,
        "https://composer.loftwah.com/top-nine",
      );
      await page.route(url.href, (r) =>
        r.continue({
          headers: { ...r.request().headers(), "X-Composer-Verification": "1" },
        }),
      );
      const [visit] = await Promise.all([
        page.waitForResponse(url.href),
        action.click(),
      ]);
      assert.equal(visit.status(), 200);
      await page.waitForURL(url.href);
      assert.match(await page.title(), /Your Top Nine/);
      const captured = csv
        .split("\n")
        .slice(0, 3)
        .map((line, i) =>
          i
            ? line
                .replace(/^[0-9-]+/, new Date().toISOString().slice(0, 10))
                .replace(/,\d+$/, ",1")
            : line,
        )
        .join("\n");
      await page.goto(base + path, { waitUntil: "domcontentloaded" });
      await panel.locator("summary").click();
      await choose(captured);
      await report.getByText(/Clicks 1 · Page loads 1/).waitFor();
      console.log(
        "QA only. One first-party Top Nine click and one confirmed tagged landing reconciled locally.",
      );
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(x, []);
    console.log(
      width,
      Date.now() - start,
      "ms local estimate, nine user-reported failures, ambiguous hold, CSV and invalid channel, 503 recovery",
      bytes.length,
      "image bytes, no X requests",
    );
  } finally {
    await browser.close();
  }
}
