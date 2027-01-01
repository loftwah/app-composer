import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { benchmarkReportHash, canonicalBenchmarkReport, parseLocalBenchmarkResult } from "../src/lib/benchmark-local-result.ts";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";

const origin = process.argv[2] || "http://127.0.0.1:4321";
const aliases = ["benchmark", "benchmarks", "evaluate", "model comparison", "test app"];
const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const field = (id) => page.locator("#local-result-" + id);
    await page.route("**/*", route => route.request().method() === "GET" ? route.continue() : route.abort());
    await page.goto(origin + "/");
    await page.locator("[data-open-apps][aria-expanded]").click();
    const search = page.locator("#app-navigation input[type=search]");
    const results = page.locator("#app-navigation [data-destination]:visible a");
    for (const alias of aliases) {
      await search.fill(alias);
      const paths = await results.evaluateAll(links => links.map(link => link.pathname));
      assert.equal(paths[0], "/benchmarks", alias);
      assert.equal(paths.filter(path => path === "/benchmarks").length, 1, alias);
    }
    await search.press("Enter");
    await page.waitForURL("**/benchmarks");
    await page.goto(origin + "/apps");
    const filter = page.locator("#app-search");
    const entry = page.locator('#benchmarks h2 a[href="/benchmarks"]');
    await filter.fill("no matching test fixture");
    await entry.waitFor({ state: "hidden" });
    for (const alias of aliases) {
      await filter.fill(alias);
      assert(await entry.isVisible(), alias);
    }
    await entry.click();
    await page.locator('.bench-nav a[href="/benchmarks/suites"]').click();
    const card = page.locator("#perf-hill-01");
    assert.match(await card.locator("dl").textContent(), /Credentials\s*None\s*Spend\s*\$0/);
    await page.waitForSelector("#local-result-suite:enabled");
    await card.locator("[data-run-pack]").press("Enter");
    const command = "node benchmarks/runner.mjs --suite PERF-HILL-01 > perf-hill-01-result.json";
    assert.equal(await field("command").textContent(), command);
    const buffer = execFileSync(process.execPath, [
      "benchmarks/runner.mjs", "--suite", "PERF-HILL-01",
    ]);
    const run = JSON.parse(buffer);
    await field("file").setInputFiles("benchmarks/results/perf-hill-01.json");
    await field("keep").click();
    await field("open-saved").waitFor();
    await page.reload();
    await field("open-saved").click();
    await field("view").getByText(/Local result · PERF-HILL-01/).waitFor();
    assert.equal(await field("command").textContent(), command);
    const open = async (buffer) => {
      await field("file").setInputFiles({ name: "run.json", mimeType: "application/json", buffer });
      await field("view").getByText(new RegExp(JSON.parse(buffer).generatedAt)).waitFor();
      await field("compare").press("Enter");
      await page.waitForSelector("#local-result-compare-view:focus");
      assert.equal(await field("command").textContent(), command);
    };
    await open(buffer);
    const comparison = field("compare-view");
    assert.match(await comparison.innerText(), /Status changes/);
    assert.ok((await comparison.innerText()).includes(run.source));
    run.pack.id = "unknown --write";
    run.generatedAt = "2026-10-01T00:00:00Z";
    await open(Buffer.from(JSON.stringify(run)));
    assert.match(await comparison.innerText(), /Cannot compare/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const report = canonicalBenchmarkReport(parseLocalBenchmarkResult(JSON.parse(buffer)));
    const privateRun = {
      id: "12345678-1234-4234-8234-123456789abc",
      sha256: await benchmarkReportHash(JSON.stringify(report)),
      verification: "owner-imported",
      importedAt: "2026-10-09T12:00:00.000Z",
    };
    const receipt = field("view").getByText(privateRun.id, { exact: false });
    const loadReceipt = async () => field("file").setInputFiles({
      name: "portable.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...report, privateRun })),
    });
    await loadReceipt();
    await receipt.waitFor();
    assert.match(await receipt.innerText(), /owner-imported/);
    await field("keep").click();
    await page.reload();
    await field("open-saved").click();
    await receipt.waitFor();
    report.suites[0].checks[0].detail += "changed";
    await loadReceipt();
    await page.getByText(/previous result is still open/).waitFor();
    assert(await receipt.isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.close();
    console.log(width, "local benchmark recovery and comparison passed");
  }
} finally {
  await browser.close();
}
