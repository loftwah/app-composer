import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium, webkit } = await loadPlaywright();
const origin = process.argv[2] || "http://127.0.0.1:4321";
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1440],
]) {
  const browser = await engine.launch(
    engine === chromium
      ? { channel: "chrome" }
      : { executablePath: process.env.WEBKIT_PATH },
  );
  try {
    const options = {
      viewport: { width, height: width === 320 ? 568 : 850 },
      hasTouch: width < 500,
      reducedMotion: "reduce",
    };
    const page = await browser.newPage(options);
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await page.goto(
      origin +
        "/share/library?project=spin&kind=image&view=list&unknown=ignored",
    );
    await page.locator(".copy-results").click();
    const url = await page.locator(".manual-copy").inputValue();
    assert(!url.includes("unknown"));
    const second = await browser.newPage(options);
    await second.goto(url);
    const titles = (p) => p.locator(".results h2").allTextContents();
    assert.deepEqual(await titles(second), await titles(page));
    await second.close();
    const link = page.locator(".preview").nth(4);
    await link.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await link.focus();
    const scroll = await page.evaluate(() => scrollY);
    const open = page.locator(".library dialog[open]");
    if (width < 500) await link.tap();
    else await link.press("Enter");
    await open.waitFor();
    await page.keyboard.press("ArrowRight");
    const title = await open.locator("h2").innerText();
    assert.equal(title, (await titles(page))[5]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await open.waitFor();
    assert.equal(await open.locator("h2").innerText(), title);
    await page.goBack();
    await open.waitFor({ state: "hidden" });
    assert.equal(
      await link.evaluate((el) => el === document.activeElement),
      true,
    );
    assert(Math.abs((await page.evaluate(() => scrollY)) - scroll) < 3);
    await page.goForward();
    await open.waitFor();
    assert.equal(await open.locator("h2").innerText(), title);
    await page.keyboard.press("Escape");
    await open.waitFor({ state: "hidden" });
    await page.goto(origin + "/share/library?project=spin&kind=video&q=pizza");
    const clip = page.locator(".preview").first();
    const file = new URL(await clip.getAttribute("data-file"), page.url()).href;
    await page.route(file, (route) => route.abort(), { times: 1 });
    await clip.click();
    const retry = open.locator("[data-retry]");
    await retry.waitFor();
    const capture = async (name) => {
      if (process.env.SHARE_PROOF)
        await page.screenshot({
          path: process.env.SHARE_PROOF + "-" + width + "-" + name + ".png",
        });
    };
    await capture("error");
    await retry.click();
    await page.waitForFunction(
      () => document.querySelector("dialog video")?.duration > 1,
    );
    await open.locator("video").evaluate((v) => (v.currentTime = 1));
    await page.waitForFunction(() => {
      const v = document.querySelector("dialog video");
      return v.currentTime >= 1 && !v.seeking;
    });
    await open
      .locator("video")
      .evaluate((v) => (v.textTracks[0].mode = "showing"));
    await page.waitForFunction(
      () =>
        document.querySelector("dialog video")?.textTracks[0]?.cues?.length > 0,
    );
    await open.locator("video").evaluate(async (v) => {
      v.muted = true;
      await v.play();
    });
    await page.waitForFunction(
      () => document.querySelector("dialog video")?.currentTime > 1.25,
    );
    await open.locator("video").evaluate((v) => v.pause());
    await capture("clip");
    assert(await open.evaluate((d) => d.scrollWidth <= d.clientWidth));
    await open.locator("[data-close]").click();
    await open.waitFor({ state: "hidden" });
    await page.goto(origin + "/share/library?kind=audio&q=trombone");
    await page.locator(".preview").first().click();
    await page.waitForFunction(
      () => document.querySelector("dialog audio")?.duration > 0,
    );
    await open
      .locator("audio")
      .evaluate((a) => (a.currentTime = a.duration / 2));
    await page.waitForFunction(() => {
      const a = document.querySelector("dialog audio");
      return a.currentTime > 0 && !a.seeking;
    });
    await page.goto(
      origin + "/share/library?project=spin&q=nonexistentclip8372",
    );
    await page.getByText("Show all media").click();
    await page.locator(".preview").first().waitFor();
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      width,
      "matched second session, focus, scroll, Back, Forward, Escape, retry, seek and audio",
    );
  } finally {
    await browser.close();
  }
}
