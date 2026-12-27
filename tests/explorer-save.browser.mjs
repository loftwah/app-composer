import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
const { chromium } = await loadPlaywright();
const home = process.argv[2] || "https://composer.loftwah.com";
assert(
  home === "https://composer.loftwah.com" ||
    /^http:\/\/127\.0\.0\.1:\d+$/.test(home),
);
for (const [engine, width] of [
  [chromium, 1366],
  [chromium, 390],
  [chromium, 320],
]) {
  const b = await engine.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width, height: 860 } });
    p.setDefaultTimeout(30000);
    await p.route("**/api/resource-actions*", (r) => r.abort());
    await p.addInitScript(() => {
      const put = Storage.prototype.setItem;
      window.count = 0;
      window.refuse = true;
      Storage.prototype.setItem = function (k, v) {
        if (k === "composer:decisions:v1") {
          window.count++;
          if (window.refuse)
            throw new DOMException("No space", "QuotaExceededError");
        }
        return put.call(this, k, v);
      };
    });
    await p.goto(home + "/explore?qa=local", { waitUntil: "domcontentloaded" });
    const choice = p.locator("input[name=goal]").first();
    await choice.waitFor({ state: "attached" });
    await p.locator("#default").press("Enter");
    const read = () =>
      p.evaluate(() => ({
        count: window.count,
        blocked: !document.querySelector("#save-status").hidden,
        saved: JSON.parse(localStorage.getItem("composer:decisions:v1"))
          ?.answers.goal,
      }));
    console.log(width, "refused", await read());
    assert((await read()).blocked);
    assert.equal((await read()).count, 1);
    await p.evaluate(() => (window.refuse = false));
    await p.locator("input[name=goal][value=hello]").check({ force: true });
    console.log(width, "retry", await read());
    assert.equal((await read()).count, 2);
    assert.equal((await read()).saved, "hello");
    assert.equal((await read()).blocked, false);
    await p.reload();
    await p
      .locator("input[name=goal][value=hello]")
      .waitFor({ state: "attached" });
    assert(await p.locator("input[name=goal][value=hello]").isChecked());
    console.log(width, "reopen", await read());
    assert.equal((await read()).count, 0);
  } finally {
    await b.close();
  }
}
