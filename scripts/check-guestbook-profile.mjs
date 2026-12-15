import assert from "node:assert/strict";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const url = new URL("/demo/connected-apps", process.argv[2]);
for (const [engine, width, colorScheme] of [[chromium, 1440, "light"], [webkit, 390, "dark"], [chromium, 320, "light"]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme });
    page.setDefaultTimeout(10000);
    await page.addInitScript(theme => localStorage.setItem("composer-theme", theme), colorScheme);
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.locator(".composition-route-primary").click();
    const bench = page.locator('[data-workbench][data-ready="true"]');
    const review = bench.locator(".bench-review button");
    const add = bench.locator(".bench-place").first();
    const featured = bench.locator("[data-bench-slot] .bench-feature");
    await review.waitFor();
    assert.equal(await add.isDisabled(), true);
    await bench.locator(".bench-guest summary").click();
    await bench.locator(".bench-guest textarea").fill("Play this again tomorrow?");
    await bench.locator(".bench-guest button").click();
    assert.equal(await bench.locator(".bench-source-editor input").inputValue(), "Play this again tomorrow?");
    assert.equal(await add.isDisabled(), true);
    await review.click();
    await add.click();
    await featured.waitFor();
    const caption = "What was playing at midnight?";
    await bench.locator(".bench-source-editor input").fill(caption);
    await featured.getByText(caption).waitFor();
    await bench.getByRole("button", { name: "See how it works" }).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.CAPTURE_DIR) await page.screenshot({ path: process.env.CAPTURE_DIR + "/profile-" + width + ".png", fullPage: true });
    await review.click();
    await featured.waitFor({state:"detached"});
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#composition-workbench").scrollIntoViewIfNeeded();
    await review.waitFor();
    assert.equal(await featured.count(), 0);
    assert.equal(await add.isDisabled(), true);
    assert.equal(await bench.locator(".bench-source-editor input").inputValue(), caption);
    console.log(engine.name(), width, "approval, placement, caption, removal and reload passed");
  } finally {
    await browser.close();
  }
}
