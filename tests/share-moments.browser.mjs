import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = process.argv[2] || "http://127.0.0.1:4321";
const query = "/share/library?project=spin&q=game+night+or+dinner";
for (const [engine, width] of [[chromium, 1366], [webkit, 390], [chromium, 320]]) {
  const browser = await engine.launch(engine === chromium
    ? { channel: "chrome" } : { executablePath: process.env.WEBKIT_PATH });
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 }, hasTouch: width < 500, reducedMotion: "reduce",
    });
    await page.addInitScript((theme) => {
      localStorage.setItem("composer-theme", theme);
      Object.defineProperty(navigator, "clipboard", { value: undefined });
    }, width === 390 ? "light" : "dark");
    const response = await page.request.get(origin + query + "&format=json&source=files");
    assert.match(response.headers()["cache-control"], /no-store/);
    const result = await response.json();
    assert.equal(result.scope, "published");
    assert.equal(result.total, 1);
    assert.equal(result.next, null);
    const [hit] = result.items;
    assert.equal(hit.cue.start, 0.682);
    assert.match(hit.cue.text, /game night or dinner/);
    assert.ok(hit.moment.includes(hit.id));
    await page.goto(origin + result.results, {waitUntil:"domcontentloaded"});
    const button = page.getByRole("button", { name: "Copy link to this moment" });
    await button.scrollIntoViewIfNeeded();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.SHARE_SHOTS) await page.screenshot({path: process.env.SHARE_SHOTS + "/moment-" + width + ".png"});
    if (width < 500) await button.tap();
    else await button.press("Enter");
    const copied = await page.locator(".manual-copy").inputValue();
    assert.equal(copied, origin + hit.moment);
    await page.goto(copied, {waitUntil:"domcontentloaded"});
    await page.waitForFunction(() => {
      const v = document.querySelector(".library dialog[open] video");
      return v?.paused && Math.abs(v.currentTime - .682) < .05 && !v.seeking && v.textTracks[0]?.mode === "showing";
    });
    await page.goBack({waitUntil:"commit"});
    await page.locator(".library dialog").waitFor({state:"hidden"});
    assert(await page.locator(".preview").evaluate(a => document.activeElement === a));
    assert(!page.url().includes("moment="));
    await page.goto(copied.replace(hit.id, "0".repeat(64)), {waitUntil:"domcontentloaded"});
    await page.getByText("That moment is no longer", {exact:false}).waitFor();
    assert.equal(await page.locator(".library dialog[open]").count(), 0);
    console.log(width, "public results, timed link, back, stale selection passed");
  } finally {
    await browser.close();
  }
}
