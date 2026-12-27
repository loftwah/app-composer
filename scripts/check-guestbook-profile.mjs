import assert from "node:assert/strict";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const url = new URL("/demo/connected-apps", process.argv[2]);
for (const [engine, width, colorScheme] of [[chromium, 1440, "light"], [webkit, 390, "dark"], [chromium, 320, "light"]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme });
    page.setDefaultTimeout(10000);
    await page.addInitScript(theme => localStorage.setItem("composer-theme", theme), colorScheme);
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.locator(".composition-route-primary").click();
    const bench = page.locator('[data-workbench][data-ready="true"]');
    const review = bench.locator(".bench-review button");
    const add = bench.locator(".bench-place").first();
    const featured = bench.locator("[data-bench-slot] .bench-feature");
    await review.waitFor();
    assert.equal(await add.isDisabled(), true);
    await bench.locator(".bench-guest summary").click();
    await bench.locator(".bench-guest textarea").fill("Play this again tomorrow?");
    await bench.locator(".bench-guest button").click();
    assert.equal(await bench.locator(".bench-source-editor input").inputValue(), "Play this again tomorrow?");
    assert.equal(await add.isDisabled(), true);
    await review.click();
    await add.click();
    await featured.waitFor();
    const caption = "What was playing at midnight?";
    await bench.locator(".bench-source-editor input").fill(caption);
    await featured.getByText(caption).waitFor();
    const unreadable = await bench.evaluate(node => {
      const ink = getComputedStyle(node).color;
      return [...node.querySelectorAll(".bench-feature, .bench-postcard, .bench-place, .bench-collection-title, .bench-connection-actions button")]
        .filter(button => getComputedStyle(button).color !== ink)
        .map(button => button.className || button.textContent);
    });
    assert.deepEqual(unreadable, []);
    await bench.getByRole("button", { name: "See how it works" }).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width <= 800) {
      const crossings = await bench.evaluate(node => {
        const wire = node.querySelector('[data-wire="0"]');
        const svg = wire.ownerSVGElement.getBoundingClientRect();
        const obstacles = [...node.querySelectorAll(".bench-review, .bench-destination .bench-app-name, .bench-collection-title, .bench-app-intro")]
          .map(el => el.getBoundingClientRect());
        const length = wire.getTotalLength();
        if (!length) return ["missing wire"];
        for (let i = 0; i <= length; i += 2) {
          const point = wire.getPointAtLength(i);
          const x = point.x + svg.left, y = point.y + svg.top;
          if (obstacles.some(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom))
            return [x, y];
        }
        return [];
      });
      assert.deepEqual(crossings, []);
    }
    if (process.env.CAPTURE_DIR) await page.screenshot({ path: process.env.CAPTURE_DIR + "/profile-" + width + ".png", fullPage: true });
    const button = name => bench.getByRole("button", {name,exact:true});
    await button("Save demo version").click();
    const published = bench.locator(".bench-published .bench-feature");
    await published.getByText(caption).waitFor();
    await review.click();
    await published.waitFor({state:"detached"});
    await button("Restore version 1").click();
    await button("Restore version 2").waitFor();
    await bench.getByRole("button", { name: /^Version 1 / }).press("Enter");
    await button("Back to latest saved version").press("Enter");
    const latest = bench.locator('.bench-timeline [aria-pressed="true"]');
    assert.ok(await latest.evaluate(node => node === document.activeElement));
    assert.equal(await latest.locator("strong").textContent(), "Version 2");
    assert.equal(await published.count(),0);
    assert.equal(await featured.count(),0);
    await review.click();
    await add.click();
    await featured.getByText(caption).waitFor();
    await button("Disconnect apps").click();
    await featured.waitFor({state:"detached"});
    await bench.locator(".bench-destination .bench-own-link").waitFor();
    await add.click();
    await featured.getByText(caption).waitFor();
    await review.click();
    await featured.waitFor({state:"detached"});
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#composition-workbench").scrollIntoViewIfNeeded();
    await review.waitFor();
    assert.equal(await featured.count(), 0);
    assert.equal(await add.isDisabled(), true);
    assert.equal(await bench.locator(".bench-source-editor input").inputValue(), caption);
    console.log(engine.name(), width, "approval, placement, caption, saved version, hide/restore, disconnect, reconnect, removal and reload passed");
  } finally {
    await browser.close();
  }
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 990 } });
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.locator(".composition-route-primary").click();
    const bench = page.locator('[data-workbench][data-ready="true"]');
    const card = bench.locator('[data-postcard-id="demo-spin"]');
    const slot = bench.locator('[data-bench-slot="0"]');
    await card.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await card.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = await card.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const start = async () => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 76, y + 24, { steps: 5 });
      assert.equal(await bench.locator(".bench-lifted").count(), 1);
    };
    await card.evaluate(node => node.addEventListener("pointerdown", e => {
      node.dataset.testPointer = String(e.pointerId);
    }, { once: true }));
    await start();
    await page.mouse.move(x + 1, y + 1);
    assert.match(await card.evaluate(node => node.style.transform), /^translate\(1px, 1px\)/);
    await card.evaluate(node => node.releasePointerCapture(Number(node.dataset.testPointer)));
    await page.mouse.move(5, 5);
    await page.mouse.up();
    assert.equal(await bench.locator(".bench-lifted").count(), 0);
    assert.equal(await card.evaluate(node => node.style.transform), "");
    assert.equal(await bench.locator('[data-wire="drag"]').getAttribute("d"), "");
    assert.equal(await slot.locator(".bench-feature").count(), 0);

    await start();
    const target = await slot.boundingBox();
    await page.mouse.move(target.x + 45, target.y + 20, { steps: 12 });
    await page.mouse.up();
    await slot.locator(".bench-feature").waitFor();
    await bench.evaluate(async node => {
      await Promise.allSettled(node.getAnimations({ subtree: true }).filter(a =>
        a.effect.getTiming().iterations !== Infinity).map(a => a.finished));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const error = await card.evaluate(node => {
      const rect = node.getBoundingClientRect();
      const path = node.closest("[data-workbench]").querySelector('[data-wire="0"]');
      const svg = path.ownerSVGElement.getBoundingClientRect();
      const anchor = path.getPointAtLength(0);
      return Math.hypot(anchor.x + svg.x - rect.right, anchor.y + svg.y - rect.y - rect.height / 2);
    });
    assert.ok(error < 2, "Settled connector missed the note by " + error + "px");
    console.log(engine.name(), "return to origin, capture loss, recovery and settled connector passed");
  } finally {
    await browser.close();
  }
}
