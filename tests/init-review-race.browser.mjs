import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium, webkit } = await loadPlaywright();
await Promise.all([[chromium, 1366], [webkit, 390]].map(async ([engine, width]) => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 500 });
    page.setDefaultTimeout(12000);
    await page.goto(new URL("/init", process.argv[2]).href, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#init-form:not([inert])");
    const title = page.locator("[name=title]");
    const review = page.locator("#import-review");
    const read = page.getByRole("button", { name: "Review · Original" });
    await title.fill("Original");
    await page.locator("#init-versions summary").press("Enter");
    await page.locator("#keep-version").press("Enter");
    await read.waitFor();

    // Hold one real open callback. The data and transaction still come from IndexedDB.
    async function delayedReview() {
      await page.evaluate(() => {
        const open = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (...args) {
          const request = open.apply(this, args);
          if (args[0] === "composer-init-versions") {
            IDBFactory.prototype.open = open;
            request.addEventListener("success", event => {
              event.stopImmediatePropagation();
              window.resumeRead = () => {
                delete window.resumeRead;
                request.onsuccess.call(request, event);
              };
            }, { once: true });
          }
          return request;
        };
      });
      await read.press("Enter");
      await page.waitForFunction(() => !!window.resumeRead);
    }
    async function finishRead() {
      await page.evaluate(async () => {
        const closed = new Promise(resolve => {
          const close = IDBDatabase.prototype.close;
          IDBDatabase.prototype.close = function () {
            close.call(this);
            if (this.name === "composer-init-versions") {
              IDBDatabase.prototype.close = close;
              resolve();
            }
          };
        });
        window.resumeRead();
        await closed;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
    }
    await delayedReview();
    await title.fill("Tomorrow");
    await finishRead();
    assert.equal(await review.isVisible(), false, "a late version reopened after editing");
    assert.equal(await title.inputValue(), "Tomorrow");
    await delayedReview();
    await page.setInputFiles("#import", {
      name: "welcome.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ title: "Newer file", intro: "Welcome", theme: "daylight" })),
    });
    await review.filter({ hasText: "Newer file" }).waitFor();
    await finishRead();
    assert.match(await review.innerText(), /Newer file/);
    await page.click("#cancel-import");
    await read.press("Enter");
    await review.filter({ hasText: "Original" }).waitFor();
    if (process.env.REVIEW) await review.screenshot({ path: process.env.REVIEW + width + ".png" });
    await page.click("#replace-import");
    assert.equal(await title.inputValue(), "Original");
    console.log(width, "edit, newer file, cancel and deliberate reopen passed");
  } finally { await browser.close(); }
}));
