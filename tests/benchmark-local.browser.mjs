import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";

const origin = process.argv[2] || "http://127.0.0.1:4321";
const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const field = (id) => page.locator("#local-result-" + id);
    await page.goto(origin + "/apps");
    await page.locator('a[href="/benchmarks"]').last().click();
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
    await page.close();
    console.log(width, "local benchmark recovery and comparison passed");
  }
} finally {
  await browser.close();
}
