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
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 568 : 850 },
      hasTouch: width < 500,
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await page.goto(origin + "/share", { waitUntil: "domcontentloaded" });
    const pins = page.locator("[data-pin]");
    for (let i = 0; i < 4; i++) await pins.nth(i).click();
    const board = page.locator(".art-board");
    const open = page.locator(".open-board");
    await open.click();
    const ids = () =>
      board
        .locator(".board-grid a")
        .evaluateAll((links) => links.map((a) => a.pathname.split("/").pop()));
    const original = await ids();
    assert.equal(original.length, 4);
    const moved = [original[3], ...original.slice(0, 3)];
    const ranks = board.locator(".board-edit select");
    await ranks.last().selectOption("0");
    assert.deepEqual(await ids(), moved);
    assert.ok(
      await ranks.first().evaluate((el) => el === document.activeElement),
    );
    assert.ok(await board.evaluate((el) => el.scrollWidth <= el.clientWidth));
    if (process.env.CAPTURE)
      await page.screenshot({ path: process.env.CAPTURE + width + ".png" });
    for (const draw of ["spin", "slots"]) {
      assert.equal(
        new URL(
          await board.locator("[data-" + draw + "-board]").getAttribute("href"),
        ).searchParams.get("board"),
        moved.join(","),
      );
    }
    const compare = board.locator("[data-wipe]");
    await compare.click();
    assert.equal(
      await board.locator(".wipe-stage img").first().getAttribute("src"),
      await board.locator(".board-grid img").first().getAttribute("src"),
    );
    await compare.click();
    await board.locator("[data-copy-shortlist]").click();
    const fallback = board.locator("textarea[readonly]");
    await fallback.waitFor();
    const url = await fallback.inputValue();
    assert.equal(new URL(url).searchParams.get("board"), moved.join(","));
    const undo = board.locator("[data-board-undo]");
    await undo.click();
    assert.deepEqual(await ids(), original);
    for (let i = 0; i < 4; i++)
      await board.locator(".board-edit button").first().click();
    assert.equal(
      await board.locator("[data-copy-shortlist]").isVisible(),
      false,
    );
    for (let i = 0; i < 4; i++) await undo.click();
    assert.deepEqual(await ids(), original);
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await board.waitFor();
    assert.deepEqual(await ids(), moved);
    assert.equal(await ranks.count(), 0);
    await board.getByText("Close", { exact: true }).click();
    await page.waitForURL((u) => !u.searchParams.has("board"));
    await open.click();
    assert.deepEqual(await ids(), original);
    assert.deepEqual(errors, []);
    console.log(engine.name(), width, "passed");
  } finally {
    await browser.close();
  }
}
