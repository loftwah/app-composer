import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const url = new URL("/review", process.argv[2]);
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto(url.href);
    const input = page.locator("#report-file");
    await page.waitForSelector("#report-file:enabled");
    const report = {
      kind: "page-inspection",
      contract: 1,
      url: "https://composer.loftwah.com/",
      sourceSha: "a".repeat(40),
      checkedAt: "2026-12-31T00:00:00Z",
      findings: [],
    };
    const submit = async (title, images) =>
      input.setInputFiles({
        name: "report.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify({ ...report, title, images })),
      });
    const missing = {
      kind: "Open Graph",
      status: "missing",
      message: "No image declared.",
    };
    await submit("Existing", []);
    await page.getByRole("heading", { name: "Existing" }).waitFor();
    const prompt = page.locator("#review-prompt");
    const saved = await prompt.inputValue();
    assert(saved.includes("Existing"));
    await submit("Conflict", [missing, { ...missing, status: "failed" }]);
    await page
      .locator("#import-status")
      .filter({ hasText: "two results for Open Graph" })
      .waitFor();
    assert.equal(await prompt.inputValue(), saved);
    await submit("Replacement", [missing, { ...missing, kind: "X / Twitter" }]);
    await page.getByRole("heading", { name: "Replacement" }).waitFor();
    assert((await prompt.inputValue()).includes("Replacement"));
    assert.equal(await page.locator("#report-findings li").count(), 2);
    console.log(
      engine.name(),
      width,
      "Imported, refused conflicting evidence, retained prior review, accepted correction",
    );
  } finally {
    await browser.close();
  }
}
