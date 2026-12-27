import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
for (const [engine, width] of [
  [chromium, 1440],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 880 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    page.setDefaultTimeout(5000);
    await page.addInitScript(() => {
      window.sent = [];
      Object.defineProperty(navigator, "share", {
        value: (payload) => {
          window.sent.push(payload);
          return new Promise((resolve, reject) => {
            window.finish = resolve;
            window.cancelShare = () =>
              reject(new DOMException("Cancelled", "AbortError"));
          });
        },
      });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text) => {
            window.copied = text;
          },
        },
      });
    });
    await page.goto(new URL("/prompts", process.argv[2]).href);
    const search = page.locator("#prompt-search");
    const matches = page.locator("[data-matches] a");
    await search.fill("sign in");
    assert.equal(await matches.first().getAttribute("href"), "#sign-in");
    if (process.env.REVIEW)
      await page.screenshot({
        path: process.env.REVIEW + width + "search.png",
      });
    await search.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    assert.ok(
      await matches.nth(1).evaluate((e) => e === document.activeElement),
    );
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/prompts#sign-in");
    assert.equal(await search.inputValue(), "");
    await page.locator("#sign-in-project").fill("Fictional harbour");
    await search.fill("fix a bug");
    await search.press("Enter");
    await page.waitForURL("**/prompts#find-bug");
    await search.fill("unknownzzz");
    await page.locator("[data-clear-search]").click();
    const count = await page.locator("[data-task-row]").count();
    assert.ok(count >= 49);
    await search.fill("send email");
    if (width < 500) await matches.first().tap();
    else await matches.first().click();
    await page.waitForURL("**/prompts#inbox");
    const share = page.locator("[data-share-prompt=inbox]");
    const goal = page.locator("#inbox-goal");
    const feedback = page.locator("[data-copy-status=inbox]");
    assert.equal(
      await page.locator("#inbox-project").inputValue(),
      "Fictional harbour",
    );
    await share.click();
    assert.ok(await goal.evaluate((e) => e === document.activeElement));
    assert.equal(await page.evaluate(() => window.sent.length), 0);
    await goal.fill("Collect enquiries for a fictional workshop.");
    await share.click();
    const text = await page
      .locator("[data-prompt-preview=inbox]")
      .textContent();
    assert.deepEqual(await page.evaluate(() => window.sent), [{ text }]);
    await goal.fill("Collect enquiries for the fictional festival.");
    await page.evaluate(() => window.finish());
    assert.equal(await feedback.textContent(), "");
    await share.click();
    await page.evaluate(() => window.cancelShare());
    await feedback.filter({ hasText: "cancelled" }).waitFor();
    await page.locator("[data-copy-completed=inbox]").click();
    const final = await page.evaluate(() => window.copied);
    assert.equal(
      final,
      await page.locator("[data-prompt-preview=inbox]").textContent(),
    );
    assert.equal(final, await page.evaluate(() => window.sent[1].text));
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("[data-download=inbox]").click(),
    ]);
    assert((await readFile(await file.path(), "utf8")).includes(final));
    assert(!page.url().includes("Fictional"));
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (process.env.REVIEW)
      await page.screenshot({ path: process.env.REVIEW + width + "share.png" });
    console.log(
      width,
      "ranked search, keyboard, selection, carry-over, required fields, simulated share, copy and Markdown passed",
    );
  } finally {
    await browser.close();
  }
}
