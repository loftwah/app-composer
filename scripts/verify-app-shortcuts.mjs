import assert from "node:assert/strict";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const base = process.argv[2] || "http://127.0.0.1:4521";
for (let [engine, width] of [
  [chromium, 1360],
  [webkit, 390],
  [chromium, 320],
]) {
  let b = await engine.launch();
  try {
    let p = await b.newPage({
      viewport: { width, height: 850 },
      hasTouch: width < 500,
      isMobile: width < 500,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    let resp = await p.goto(base + "/apps", { timeout: 60000 });
    assert.equal(resp.status(), 200);
    let star = p.locator("[data-star=paperwork]"),
      fav = p.locator("#favourites a");
    if (process.env.APP_PROOF)
      await p.screenshot({
        path: process.env.APP_PROOF + "-initial-" + width + ".png",
      });
    await star.click({ timeout: 10000 });
    assert.equal(await fav.count(), 1);
    await p.reload();
    await fav.waitFor({ state: "attached", timeout: 6000 });
    assert.match(await fav.getAttribute("href"), /paperwork.loftwah.com/);
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForTimeout(350);
    if (process.env.APP_PROOF)
      await p.screenshot({
        path: process.env.APP_PROOF + "-starred-" + width + ".png",
      });
    await p.locator("#app-search").fill("garden form");
    assert.equal(await p.locator("[data-app]:visible").count(), 1);
    assert(!(await fav.isVisible()));
    await star.click();
    await p.locator("#app-reset").click();
    assert.equal(await fav.count(), 0);
    await p.locator(".directory-filters summary").click();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await p.evaluate(() =>
      localStorage.setItem(
        "maestro.starred-apps.v1",
        '["javascript:alert(0)","paperwork","paperwork","bogus"]',
      ),
    );
    await p.reload();
    await fav.waitFor({ state: "attached", timeout: 6000 });
    assert.equal(await fav.count(), 1);
    const links = await p
      .locator("[data-examples] a")
      .evaluateAll((els) => els.map((el) => el.href));
    assert.deepEqual(links, [
      "https://media.loftwah.com/tools/video-clip#script",
      "https://paperwork.loftwah.com/?sample=completed",
      "https://ldraw.loftwah.com/#examples",
      base + "/demo/connected-apps",
    ]);
    assert.deepEqual(errors, []);
    console.log(width, links);
  } finally {
    await b.close();
  }
}
