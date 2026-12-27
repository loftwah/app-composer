import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4378/spin";
const dir = process.env.SP16_PROOF;
if (dir) await mkdir(dir, { recursive: true });
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const ctx = await b.newContext({
      hasTouch: true,
      viewport: { width: 1440, height: 900 },
    });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6000);
    await p.addInitScript(() => {
      window.started = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.started++;
        return start.apply(this, args);
      };
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (s) => {
            window.beat = s;
          },
        },
      });
    });
    const act = (a) => p.locator('#sp16 [data-do="' + a + '"]').click();
    const tab = (a) => p.locator('#sp16 [data-view="' + a + '"]').click();
    const lcd = () => p.locator("#sp-lcd").innerText();
    const shot = async (n) => {
      if (dir)
        await p.screenshot({
          path: dir + "/" + engine.name() + "-" + n + ".png",
        });
    };
    await p.goto(base + "?sp16=1&groove=28", { waitUntil: "networkidle" });
    assert.match(await lcd(), /174 BPM/);
    const n = await p.evaluate(() => window.started);
    if (engine === chromium) {
      const cdp = await ctx.newCDPSession(p);
      const points = [];
      for (const i of [0, 1, 2]) {
        const { x, y, width, height } = await p
          .locator('[data-hit="' + i + '"]')
          .boundingBox();
        points.push({ x: x + width / 2, y: y + height / 2, id: i + 1 });
      }
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: points,
      });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      assert.equal(await p.evaluate(() => window.started), n + 3);
    }
    await tab("fx");
    await p.locator("[data-fx=echo]").click();
    await tab("live");
    await act("stash");
    await tab("fx");
    await act("clean");
    await tab("live");
    await act("recall");
    assert.match(await lcd(), /echo/);
    await act("play");
    await act("stream");
    await shot("stream");
    await act("expand");
    await act("compact");
    await shot("compact");
    await act("expand");
    await act("full");
    await p.waitForFunction(() => document.fullscreenElement !== null);
    await act("full");
    await p.waitForFunction(() => document.fullscreenElement === null);
    await act("stop");
    await tab("share");
    await p.locator('[data-scope="beat"]').click();
    await act("share");
    await p.waitForFunction(() => window.beat);
    const link = await p.evaluate(() => window.beat);
    assert.ok(link.length < 3500);
    const shared = await b.newPage();
    await shared.goto(link, { waitUntil: "networkidle" });
    assert.match(await shared.locator("#sp-lcd").innerText(), /174 BPM/);
    assert.match(await shared.locator("#sp-lcd").innerText(), /echo/);
    const again = await shared.locator("#sp16 [data-do=play]");
    await again.click();
    assert.equal(await again.getAttribute("aria-pressed"), "true");
    await shared.close();
    await tab("pads");
    await act("clear");
    await p.locator('#sp16 [data-step="0"]').click();
    assert.equal(
      await p.locator('#sp16 [data-step="0"]').getAttribute("aria-pressed"),
      "true",
    );
    await p.locator('#sp16 [data-step="1"]').tap();
    assert.equal(
      await p.locator('#sp16 [data-step="1"]').getAttribute("aria-pressed"),
      "true",
    );
    await act("play");
    await act("hide");
    await p.keyboard.press("Shift+Escape");
    await p.keyboard.press("Backquote");
    assert.match(await lcd(), /STOP/);
    assert.deepEqual(errors, []);
    console.log(engine.name(), {
      linkBytes: link.length,
      multitouch: engine === chromium,
      errors,
    });
  } finally {
    await b.close();
  }
}
