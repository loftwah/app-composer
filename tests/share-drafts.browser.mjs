import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium, webkit } = await loadPlaywright();
const origin = process.argv[2] || "http://127.0.0.1:4321";
const url = origin + "/share/library?project=creator-hub&kind=video&q=postcard";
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
      viewport: { width, height: 850 },
      reducedMotion: "reduce",
      hasTouch: width < 500,
    };
    const page = await browser.newPage(options);
    await page.goto(url);
    const cards = page.locator(".results article");
    assert.equal(await cards.count(), 2);
    for (let index = 0; index < 2; index++) {
      const card = cards.nth(index);
      assert.equal(
        await card.locator("a.preview").getAttribute("href"),
        "/release/profile-and-guestbook#film",
      );
      assert.equal(
        await card.getByText("Read transcript").getAttribute("href"),
        "/creator-hub/workshop-film-20261117.txt",
      );
      if (new URL(origin).hostname === "127.0.0.1") {
        await card.locator("a.preview").click();
        const video = page.locator(".library dialog video");
        await video.evaluate(async (v) => {
          if (v.error) throw Error(v.error.message);
          if (v.readyState < 1)
            await new Promise((resolve, reject) => {
              v.onloadedmetadata = resolve;
              v.onerror = reject;
              setTimeout(() => reject(Error("No video metadata")), 10000);
            });
          v.muted = true;
          await v.play();
          await new Promise((resolve) => {
            v.onseeked = resolve;
            v.currentTime = 17;
          });
          v.pause();
        });
        const info = await video.evaluate((v) => [
          v.videoWidth,
          v.videoHeight,
          v.duration,
          v.currentTime,
        ]);
        assert.ok(
          info[0] * info[1] === 1280 * 720 &&
            Math.abs(info[2] - 34) < 0.1 &&
            Math.abs(info[3] - 17) < 1,
        );
        console.log(width, info);
        await page.locator(".library [data-close]").click();
      }
    }
    await cards.filter({ hasText: "Portrait" }).locator("[data-pick]").click();
    const panel = page.locator("[data-selection]");
    await panel.locator("summary").click();
    await panel.locator("li a").waitFor();
    await panel
      .locator("textarea")
      .fill("Jules sent a postcard. Who can see it?");
    if (process.env.PROOF_DIR)
      await panel.screenshot({
        path: process.env.PROOF_DIR + "/draft-" + width + ".png",
      });
    assert.ok(
      await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    async function save(p) {
      const [download] = await Promise.all([
        p.waitForEvent("download"),
        p.locator("[data-export-list]").click(),
      ]);
      return JSON.parse(readFileSync(await download.path()));
    }
    const file = await save(page);
    assert.equal(file.items[0].draft, "Jules sent a postcard. Who can see it?");
    const next = await browser.newPage(options);
    await next.goto(url);
    let mode = "offline";
    await next.route("**/share/library?selection=public", async (route) => {
      if (mode === "offline") return route.abort();
      const response = await route.fetch();
      const records = await response.json();
      if (mode === "withdrawn")
        return route.fulfill({
          json: records.filter((r) => r.id !== file.items[0].id),
        });
      return route.fulfill({ response });
    });
    await next.locator("[data-selection] summary").click();
    const input = next.locator("[data-list-file]");
    const reopen = () =>
      input.setInputFiles({
        name: "test.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(file)),
      });
    file.items[0].href = "https://example.invalid/private";
    await reopen();
    await next.getByText(/Could not check this item/).waitFor();
    assert.equal(await next.locator("[data-picks] a").count(), 0);
    const text = next.locator("[data-picks] textarea");
    assert.equal(await text.inputValue(), file.items[0].draft);
    await text.fill("Edited offline");
    const revised = await save(next);
    assert.equal(revised.items[0].draft, "Edited offline");
    assert.equal(revised.items[0].href, undefined);
    mode = "available";
    await reopen();
    await next.locator("[data-picks] a").waitFor();
    mode = "withdrawn";
    await reopen();
    await next.getByText(/Unavailable or changed/).waitFor();
    assert.equal(await next.locator("[data-picks] a").count(), 0);
    assert.equal(await text.inputValue(), "Edited offline");
    console.log(
      width,
      "private draft, offline edit, recheck, sudden withdrawal passed",
    );
  } finally {
    await browser.close();
  }
}
