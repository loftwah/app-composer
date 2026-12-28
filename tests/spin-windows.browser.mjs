import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const base = new URL(process.argv[2] || "http://localhost:4321").origin;
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      colorScheme: width === 390 ? "dark" : "light",
    });
    await p.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(base + "/")
        ? r.continue()
        : r.abort(),
    );
    await p.goto(base + "/benchmarks");
    await p.getByRole("link", { name: "Replay Spin on Windows" }).click();
    await p
      .getByRole("heading", { name: "Spin on Windows", exact: true })
      .waitFor();
    const row = p
      .locator("table:visible")
      .first()
      .getByRole("row")
      .filter({ hasText: "Enter to Heads" });
    assert.deepEqual(await row.getByRole("cell").allTextContents(), [
      "96",
      "91",
    ]);
    await p.getByLabel("Run 3", { exact: true }).check();
    assert.deepEqual(await row.getByRole("cell").allTextContents(), [
      "98",
      "159",
    ]);
    await p.getByLabel("Run 3", { exact: true }).press("ArrowLeft");
    assert.deepEqual(await row.getByRole("cell").allTextContents(), [
      "96",
      "81",
    ]);
    for (const summary of await p.locator(".study summary").all())
      await summary.click();
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    const href = await p
      .getByRole("link", { name: "Download all measurements" })
      .getAttribute("href");
    const data = await (await p.request.get(base + href)).json();
    assert.equal(data.windows.runs.length, 6);
    assert.equal(data.control.paired.series[0].blocks.length, 10);
    assert.equal(
      await p
        .getByRole("link", { name: /Choose the next test/ })
        .getAttribute("href"),
      data.decision,
    );
    if (process.env.CAPTURE_DIR) {
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({
        path: process.env.CAPTURE_DIR + "/spin-" + width + ".png",
      });
      await p
        .locator(".study fieldset")
        .evaluate((e) => e.scrollIntoView({ block: "center" }));
      await p.screenshot({
        path: process.env.CAPTURE_DIR + "/runs-" + width + ".png",
      });
    }
    console.log(width, "passed");
  } finally {
    await browser.close();
  }
}
