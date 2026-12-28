import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4417";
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
    const opts = { viewport: { width, height: 780 }, hasTouch: width < 500 };
    const plain = await browser.newPage({ ...opts, javaScriptEnabled: false });
    await plain.goto(base + "/share", { waitUntil: "domcontentloaded" });
    await plain.click(".gallery-more > summary");
    const summary = plain.locator(".saved-boards summary");
    await summary.click();
    assert(await plain.locator("[data-shelf-help]").isVisible());
    assert(await plain.locator("[data-shelf-tools]").isHidden());
    assert(await plain.locator("[data-artwork-open]").count() > 0);
    await summary.click();
    await plain.click(".gallery-more > summary");
    await plain.evaluate(() => document.fonts.ready.then(() => true));
    const before = await plain.locator("[data-artwork-grid]").boundingBox();
    await plain.close();
    const p = await browser.newPage(opts);
    p.setDefaultTimeout(9500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(base + "/share", { waitUntil: "domcontentloaded" });
    await p.locator("[data-shelf-tools]:not([hidden])").waitFor({ state: "attached" });
    await p.evaluate(() => document.fonts.ready.then(() => true));
    const after = await p.locator("[data-artwork-grid]").boundingBox();
    assert(Math.abs(before.y - after.y) < 5, "shortlist upgrade moved the gallery");
    for (let i = 0; i < 3; i++) await p.locator("[data-pin]").nth(i).click();
    await p.click(".open-board");
    await p.click(".save-board summary");
    await p.fill(".save-board input", "Friday session");
    await p.fill(".save-board textarea", "Private notes <sample>");
    await p.selectOption(".save-board select", { index: 2 });
    await p.click(".save-board [type=submit]");
    await p.waitForSelector(".save-board [role=status]:not(:empty)");
    assert.match(await p.textContent(".save-board [role=status]"), /Saved/);
    assert(
      await p
        .locator(".art-board")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    if (process.env.CAPTURE)
      await p.screenshot({
        path: process.env.CAPTURE + "review" + width + ".png",
      });
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      p.click("[data-download-review]"),
    ]);
    await p.keyboard.press("Escape");
    await p.reload({ waitUntil: "domcontentloaded" });
    if (await p.locator(".gallery-more:not([open])").count()) await p.click(".gallery-more > summary");
    await p.click(".saved-boards summary");
    assert.equal(await p.locator(".review-list article").count(), 1);
    assert.match(await p.textContent(".review-list"), /Private notes <sample>/);
    const q = await browser.newPage(opts);
    q.setDefaultTimeout(10000);
    await q.goto(base + "/share", { waitUntil: "domcontentloaded" });
    if (await q.locator(".gallery-more:not([open])").count()) await q.click(".gallery-more > summary");
    await q.click(".saved-boards summary");
    await q.setInputFiles("[data-read-file]", await d.path());
    await q.waitForSelector(".review-list article");
    await q.setInputFiles("[data-read-file]", {
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":1,"boards":[{}]}'),
    });
    await q.waitForFunction(() =>
      document
        .querySelector(".saved-boards [role=status]")
        .textContent.includes("Couldn’t"),
    );
    assert.equal(await q.locator(".review-list article").count(), 1);
    await q.locator(".review-list a").first().click();
    await q.waitForSelector(".art-board[open]");
    assert.equal(await q.locator(".board-grid a").count(), 3);
    assert(!q.url().includes("Friday") && !q.url().includes("Private"));
    assert.deepEqual([...new URL(q.url()).searchParams.keys()], ["board"]);
    assert.equal(await q.inputValue(".save-board textarea"), "");
    await q.keyboard.press("Escape");
    if (await q.locator(".gallery-more:not([open])").count()) await q.click(".gallery-more > summary");
    await q.click(".saved-boards summary");
    await q.getByRole("button", { name: "Remove", exact: true }).click();
    await q.getByRole("button", { name: "Confirm removal" }).click();
    assert.equal(await q.locator(".review-list article").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      width,
      "save, reopen, private download, fresh import, bad-file recovery and public link passed",
    );
  } finally {
    await browser.close();
  }
}
