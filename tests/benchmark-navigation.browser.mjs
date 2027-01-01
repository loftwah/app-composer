import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const site = new URL(process.argv[2] || "http://127.0.0.1:4321").origin;
const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [[chromium, 1280], [webkit, 390], [chromium, 320]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      serviceWorkers: "block", viewport: { width, height: 850 },
      hasTouch: width < 500, isMobile: width < 500,
    });
    await page.route("**/*", route => {
      const request = route.request();
      return request.method() === "GET" && new URL(request.url()).origin === site
        && request.resourceType() !== "media" ? route.continue() : route.abort();
    });
    page.setDefaultTimeout(12000);
    const nav = page.getByRole("navigation", { name: "Benchmarks sections" });
    const open = async name => {
      await nav.getByRole("link", { name }).click();
      await page.waitForLoadState("domcontentloaded");
    };
    const select = page.locator("#local-result-suite:enabled");
    const command = page.locator("#local-result-command");
    const expectPack = async id => {
      assert.equal(await select.inputValue(), id);
      assert.equal(await command.textContent(), await select.locator("option:checked").getAttribute("data-command"));
      assert.equal(await nav.locator("[data-current-pack]").textContent(), id);
      assert.equal(new URL(page.url()).searchParams.get("pack"), id);
    };
    await page.goto(site + "/benchmarks/suites#perf-hill-01");
    await expectPack("PERF-HILL-01");
    await page.locator('[data-run-pack="PERF-HILL-01"]').click();
    await open("Compare runs");
    const run = await page.locator("[data-blind-review]").getAttribute("data-run");
    assert(run);
    await open("Recorded checks");
    await open("Studio reports");
    await open("Test suites");
    await expectPack("PERF-HILL-01");
    await select.selectOption("CLOUD-COST-01");
    await page.reload();
    await expectPack("CLOUD-COST-01");
    await open("Cloudflare feedback");
    await page.locator('form input[name="q"]').press("Enter");
    await page.waitForURL(url => url.searchParams.has("q"));
    await open("Local runs");
    await expectPack("CLOUD-COST-01");
    assert.equal(new URL(page.url()).hash, "#local-result");
    await page.goto(site + "/benchmarks/compare?run=" + run + "&pack=CLOUD-COST-01");
    await open("Recorded checks");
    await open("Compare runs");
    assert.equal(new URL(page.url()).searchParams.get("run"), run);
    await page.goto(site + "/benchmarks/runs/" + run + "?pack=CLOUD-COST-01");
    await open("Test suites");
    await expectPack("CLOUD-COST-01");
    assert.equal(new URL(page.url()).searchParams.get("run"), run);
    await page.goto(site + "/benchmarks/suites?pack=UNREVIEWED-01&run=UNKNOWN");
    assert.equal(await select.inputValue(), await select.locator("option").first().getAttribute("value"));
    assert.equal(await nav.locator("[data-current-pack]").isVisible(), false);
    await open("Recorded checks");
    assert.equal(new URL(page.url()).search, "");
    console.log(width, engine.name(), "catalogue selection, run return and unknown target checks passed");
  } finally {
    await browser.close();
  }
}
