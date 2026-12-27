import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4416/sp16/";
const dir = process.env.SP16_PROOF;
if (dir) await mkdir(dir, { recursive: true });
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const page = await b.newPage({ hasTouch: true, reducedMotion: "reduce" });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.starts = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.starts++;
        return start.apply(this, args);
      };
    });
    await page.goto(base);
    const root = page.locator("#sp16[open]");
    await root.waitFor();
    const click = (s) => root.locator(s).click();
    const tab = (name) => click('[data-view="' + name + '"]');
    const pressed = (s) => root.locator(s).getAttribute("aria-pressed");
    const shot = async (name) => {
      if (dir)
        await page.screenshot({
          path: dir + "/" + engine.name() + "-" + name + ".png",
        });
    };
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
      [844, 390],
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await page.setViewportSize({ width, height });
      await root.evaluate((n) => (n.scrollTop = 0));
      const metrics = await root.evaluate((n) => {
        const inside = Array.from(
          n.querySelectorAll(
            "[data-hit],[data-mix],[data-do=panic],[data-do=talk],[data-do=record]",
          ),
        ).every((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.bottom <= innerHeight &&
            r.left >= 0 &&
            r.right <= innerWidth &&
            r.width > 0 &&
            r.top >= 0
          );
        });
        return [inside, n.scrollWidth <= n.clientWidth + 1];
      });
      assert.deepEqual(metrics, [true, true], width + " stage");
      await shot("stage-" + width);
    }
    await page.setViewportSize({ width: 1440, height: 1080 });
    await tab("pads");
    await root.locator("#sp-length").selectOption("2");
    await tab("grid");
    assert.equal(await root.locator("[data-cell]").count(), 256);
    const cell = '[data-cell="241"]',
      next = '[data-cell="242"]';
    await root.locator(cell).focus();
    await page.keyboard.press("Space");
    assert.equal(await pressed(cell), "true");
    await page.keyboard.press("ArrowRight");
    assert.equal(
      await root.locator(next).evaluate((n) => n === document.activeElement),
      true,
    );
    await click("[data-mark]");
    await click(cell);
    await click("[data-op=right]");
    assert.equal(await pressed(next), "true");
    assert.equal(await pressed(cell), "false");
    await click("[data-op=copy]");
    await click('[data-turn="1"]');
    await click("[data-op=paste]");
    assert.equal(await pressed(next), "true");
    await click("[data-op=clear]");
    assert.equal(await pressed(next), "false");
    await click("[data-do=undo]");
    await click('[data-turn="1"]');
    assert.equal(await pressed(next), "true");
    await click('[data-turn="-1"]');
    await root.evaluate((n) => (n.scrollTop = 0));
    await shot("grid");
    await tab("practice");
    await root.locator("[data-var=bpm]").evaluate((n) => {
      n.value = 220;
      n.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // An artificial finger follows the actual lit pad in each reply bar.
    // Only count a rising edge, as the triggered pad also changes its class.
    await page.evaluate(() => {
      const pads = document.querySelectorAll("#sp-pads button");
      const observer = new MutationObserver((list) => {
        if (
          !document
            .querySelector("#sp-phase")
            .textContent.startsWith("Your turn")
        )
          return;
        for (const change of list) {
          const pad = change.target;
          if (
            pad.classList.contains("guide") &&
            !change.oldValue?.includes("guide")
          ) {
            const code = "Key" + pad.querySelector("kbd").textContent;
            for (const type of ["keydown", "keyup"])
              document.body.dispatchEvent(
                new KeyboardEvent(type, { code, bubbles: true }),
              );
          }
        }
      });
      for (const pad of pads)
        observer.observe(pad, {
          attributes: true,
          attributeFilter: ["class"],
          attributeOldValue: true,
        });
      window.practiceObserver = observer;
      window.before = window.starts;
    });
    await click("#sp-train");
    await page.waitForFunction(() =>
      document.querySelector("#sp-phase").textContent.includes("Your turn"),
    );
    await shot("practice");
    await page.waitForFunction(() =>
      document.querySelector("#sp-result").textContent.includes("%"),
    );
    const score = await root.locator("#sp-result").textContent();
    const starts = await page.evaluate(() => {
      window.practiceObserver.disconnect();
      return window.starts - window.before;
    });
    console.log(engine.name(), score, starts, "practice sources");
    assert.ok(parseInt(score) > 75);
    assert.ok(starts >= 16 && starts <= 20);
    await click("#sp-train");
    assert.equal(await pressed("[data-do=play]"), "false");
    // A recording begun during the lesson must survive ending that lesson.
    await click("#sp-train");
    await click("[data-do=overdub]");
    await page.keyboard.press("x");
    await click("#sp-train");
    assert.equal(await pressed("[data-do=overdub]"), "true");
    assert.equal(await pressed("[data-do=play]"), "true");
    await click("[data-do=stop]");
    assert.equal(await pressed("[data-do=overdub]"), "false");
    await tab("jam");
    await click("[data-do=backing]");
    await tab("practice");
    await click("#sp-train");
    await page.waitForFunction(() =>
      document.querySelector("#sp-phase").textContent.includes("Listen"),
    );
    await click("#sp-train");
    assert.equal(await pressed("[data-do=play]"), "true");
    await click("#sp-train");
    await page.keyboard.press("Shift+Escape");
    assert.equal(await pressed("#sp-train"), "false");
    assert.equal(await pressed("[data-do=play]"), "false");
    assert.equal(await root.locator(".guide").count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
