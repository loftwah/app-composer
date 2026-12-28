import assert from "node:assert/strict";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = process.argv[2] || "http://127.0.0.1:4481";
for (const [engine, width] of [[chromium, 1440], [webkit, 390], [chromium, 320]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: {width, height: 850}, isMobile: width < 500, hasTouch: width < 500 });
    page.setDefaultTimeout(13000);
    await page.goto(origin + "/apps?device=phone");
    const field = page.locator("#app-search");
    await field.waitFor();
    const card = page.locator("#linkcheck");
    assert(await card.isVisible());
    assert(await page.locator("#hello").isVisible());
    assert(!await page.locator("#ldraw").isVisible());
    await field.fill("link check");
    await card.locator(".entry-details > summary").click();
    await card.locator(".device-support details summary").click();
    assert.match(await card.innerText(), /WebKit 390px/);
    await field.fill("zzzzzzzzzz");
    await page.click("#app-clear-filters");
    assert.equal(await page.inputValue("#app-device"), "");
    assert.equal(new URL(page.url()).searchParams.has("device"), false);
    await page.click(".directory-filters summary");
    await page.selectOption("#app-device","limited");
    assert(await page.locator("#launch-kit").isVisible());
    assert(await page.locator("#paperwork").isVisible());
    assert(!await card.isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1));
    await page.reload();
    await field.waitFor();
    assert.equal(await page.inputValue("#app-device"), "limited");
    await page.click("#app-reset");
    await field.fill("trim");
    const tools = page.locator("[data-task-match]:visible");
    assert.equal(await tools.count(), 2);
    await field.press("Enter");
    assert(await tools.first().evaluate(link => link === document.activeElement));
    for (const [query, suffix] of [
      ["trim audio", "/tools/audio-trim"], ["trim a video", "/tools/video-clip"],
      ["resize image", "/tools/images"], ["compare WAVs", "/tools/audio-compare"],
      ["add music", "/tools/add-music"], ["drum machine", "/sp16/"],
    ]) {
      await field.fill(query);
      assert.equal(await tools.count(), 1, query);
      assert((await tools.first().getAttribute("href")).endsWith(suffix), query);
    }
    await field.fill("launch kit html");
    await page.locator('#launch-kit a[href$="site-url"]').click();
    await page.waitForSelector("#site-url");
    console.log(width,"passed");
  } finally { await browser.close(); }
}
