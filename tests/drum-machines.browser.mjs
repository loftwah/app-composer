import assert from "node:assert/strict";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";
import { drums, machines } from "../src/lib/drum-machines.mjs";
import { drumFeature } from "../src/lib/drum-feature.ts";

const url = new URL(drums.path, process.argv[2] || "http://127.0.0.1:4378");
const browser = await launchLayoutBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(url.href + "#mp16", { waitUntil: "domcontentloaded" });
  await page.locator("#mp16 .start").waitFor();
  assert.equal(await page.locator("article video").count(), drumFeature ? 3 : 2);
  for (const machine of machines) {
    const deck = page.locator("#" + machine.id);
    assert.equal(await deck.locator(".launch").getAttribute("href"), machine.play);
    assert.equal(await deck.locator("track").getAttribute("src"), machine.captions);
  }
  if (drumFeature) {
    await page.click("#watch .start");
    await page.waitForFunction(() => document.querySelector("#watch video").currentTime > 0);
    assert.ok((await page.request.get(new URL(drumFeature.transcript, url).href)).ok());
  }
  await page.click("#mp16 .pattern-toggle");
  await page.click("#mp16 .slow");
  await page.click('#mp16 [data-bar="2"]');
  await page.waitForFunction(() => {
    const video = document.querySelector("#mp16 video");
    return !video.paused && video.currentTime > 5.8 && video.currentTime < 8.2;
  });
  assert.equal(await page.locator("#mp16 .pattern .hit").count(), 14);
  assert.equal(await page.locator("#mp16 .slow").getAttribute("aria-pressed"), "true");
  await page.click("#mp16 .switch");
  await page.waitForFunction(() => {
    const video = document.querySelector("#sp16 video");
    return !video.paused && video.currentTime > 5.8 && video.currentTime < 8.2 &&
      [...document.querySelectorAll("article video")].every(item => item === video || item.paused);
  });
  assert.equal(new URL(page.url()).hash, "#sp16");
  assert.equal(await page.locator("#sp16 video").evaluate(v => v.playbackRate), 0.5);
  assert.equal(await page.locator("#sp16 .pattern").isVisible(), true);
  assert.equal(await page.locator("#sp16 [data-number]").textContent(), "3");
  await page.click('#sp16 [data-bar="3"]');
  await page.waitForFunction(() => document.querySelector("#sp16 [data-number]").textContent === "4");
  assert.equal(await page.locator("#sp16 .pattern .hit").count(), 16);
  await page.click("#sp16 .slow");
  assert.equal(await page.locator("#sp16 video").evaluate(v => v.playbackRate), 1);
  await page.locator("article video").evaluateAll(videos => {
    for (const video of videos) video.textTracks[0].mode = "hidden";
  });
  await page.waitForFunction(() =>
    [...document.querySelectorAll("article video")].every(video => video.textTracks[0].cues?.length),
  );
  await page.setViewportSize({ width: 320, height: 700 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.route("**/drum-machines/mp16.mp4", route => route.abort());
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.click("#mp16 .start");
  await page.locator("#mp16 .failure:not(:empty)").waitFor();
  await page.unroute("**/drum-machines/mp16.mp4");
  await page.click('#mp16 [data-bar="0"]');
  await page.waitForFunction(() => document.querySelector("#mp16 video").currentTime > .6);
  assert.equal(await page.locator("#mp16 .failure").textContent(), "");
  assert.deepEqual(errors, []);
  const basic = await browser.newPage({ javaScriptEnabled: false });
  await basic.goto(url.href + "#sp16", { waitUntil: "domcontentloaded" });
  assert.equal(await basic.locator(".decks video[controls]").count(), 2);
  assert.equal(await basic.locator(".start:visible, .switch:visible, .bars:visible, .practice:visible").count(), 0);
  console.log(browser.browserType().name(), url.href, "passed");
} finally {
  await browser.close();
}
