// Run against a private handoff directory. Browser dependencies are optional.
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const [folder] = process.argv.slice(2);
const result = JSON.parse(readFileSync(join(folder, "result.json"), "utf8"));
assert.equal(
  createHash("sha256")
    .update(readFileSync(join(folder, "after.html")))
    .digest("hex"),
  result.html,
);
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 320],
  [chromium, 1440],
]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({ viewport: { width, height: 844 } });
    const requests = [];
    p.on("request", (r) => {
      if (!r.url().startsWith("file:")) requests.push(r.url());
    });
    await p.route(/^https?:/, (r) => r.abort());
    for (const state of ["before", "after"]) {
      await p.goto(pathToFileURL(join(folder, state + ".html")).href);
      assert.equal(
        await p
          .locator("header div")
          .evaluate((el) => el.firstChild.textContent),
        state === "before" ? "Maestro" : "Maestro Studio",
      );
      assert.equal(
        await p.locator("html").evaluate((el) => getComputedStyle(el).fontSize),
        state === "before" ? "16px" : "18px",
      );
      assert.equal(
        await p.locator("img").evaluate((el) => el.naturalWidth),
        96,
      );
      const control = p.locator("summary");
      await control.click();
      assert.ok(await p.locator("details p").isVisible());
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        0,
      );
      await p.screenshot({ path: join(folder, state + width + ".png") });
      await control.press("Enter");
      assert.ok(await p.locator("details p").isHidden());
      console.log(width, state, "open and close passed");
    }
    assert.deepEqual(requests, []);
  } finally {
    await b.close();
  }
}
