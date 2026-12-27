import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4378/spin?sp16=1";
const dir = process.env.SP16_PROOF;
if (dir) await mkdir(dir, { recursive: true });
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width: 1366, height: 850 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => {
      window.hits = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.hits++;
        return start.apply(this, args);
      };
    });
    await p.goto(base, { waitUntil: "domcontentloaded", timeout: 30000 });
    const root = p.locator("#sp16[open]");
    const click = (s) => root.locator(s).click();
    const keys = () => click('[data-view="keys"]:visible');
    const map = () =>
      root
        .locator("[data-hit] kbd")
        .evaluateAll((ns) => ns.map((_, i) => ns[i ^ 12].textContent).join(""));
    const set = (v) => root.locator("#sp-keys").selectOption(v);
    const photo = async (name) => {
      if (dir)
        await p.screenshot({
          path: dir + "/" + engine.name() + "-" + name + ".png",
        });
    };
    await root.waitFor();
    await p.evaluate(() => document.fonts.ready);
    const bounds = () =>
      root.evaluate((r) =>
        [r, ...r.querySelectorAll("[data-hit],.sp-top,.sp-mix")].map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x, y, width, height];
        }),
      );
    const expected = await bounds();
    for (const tab of [
      "grid",
      "feel",
      "keys",
      "practice",
      "live",
      "edit",
      "jam",
      "pads",
    ]) {
      await click('[data-view="' + tab + '"]:visible');
      assert.deepEqual(await bounds(), expected, tab + " moved the case");
    }
    await keys();
    for (const [label, value] of Object.entries({
      Split: "ZXCVM,./ASDFJKL;",
      Home: "ASDFJKL;QWERUIOP",
      Centre: "CVBNDFGHERTY3456",
      Right: "M,./JKL;UIOP7890",
      Wide: "ASDFHJKLQWERTYUI",
      Grid: "ZXCVASDFQWER1234",
    })) {
      await set(label);
      assert.equal(await map(), value);
      if (label === "Split") await photo("keys");
      const before = await p.evaluate(() => window.hits);
      for (const key of value.toLowerCase()) await p.keyboard.press(key);
      assert.equal(await p.evaluate(() => window.hits), before + 16, label);
    }
    await set("Split");
    const n = await p.evaluate(() => window.hits);
    await click('[data-assign="0"]');
    await p.keyboard.press("/");
    assert.equal(await map(), "/XCVM,.ZASDFJKL;");
    assert.equal(await p.evaluate(() => window.hits), n);
    await p.keyboard.press("Shift+Slash");
    assert.equal(await p.evaluate(() => window.hits), n + 1);
    await click("#sp-key-undo");
    assert.equal(await map(), "ZXCVM,./ASDFJKL;");
    await click('[data-assign="0"]');
    await p.keyboard.press("BracketRight");
    await p.keyboard.press("Escape");
    assert.equal(await map(), "ZXCVM,./ASDFJKL;");
    await click('[data-assign="0"]');
    await p.keyboard.press("g");
    const custom = "GXCVM,./ASDFJKL;";
    assert.equal(await map(), custom);
    await click("#sp-key-save");
    await click('[data-page="keys"] summary');
    await root.locator("#sp-map").fill("AAAAAAAAAAAAAAAA");
    await click("#sp-key-apply");
    assert.equal(await map(), custom);
    await set("Right");
    await p.waitForTimeout(220);
    await p.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
    await keys();
    assert.equal(await map(), "M,./JKL;UIOP7890");
    await set("Slot 1");
    assert.equal(await map(), custom);
    for (const [width, height] of [
      [1366, 850],
      [390, 844],
      [320, 568],
    ]) {
      await p.setViewportSize({ width, height });
      await root.locator("#sp-key-grid").scrollIntoViewIfNeeded();
      if (width === 390) await photo("keys-mobile");
      const count = await root.evaluate((r) => {
        const nodes = [
          r,
          ...r.querySelectorAll(
            "#sp-pads, [data-hit], .sp-top, .sp-mix, #sp-kit, #sp-key-grid",
          ),
        ];
        const snapshot = () =>
          JSON.stringify(
            nodes.map((b) => {
              const { x, y, width, height } = b.getBoundingClientRect();
              return [x, y, width, height];
            }),
          );
        const first = snapshot(),
          picker = r.querySelector("#sp-kit");
        for (const option of picker.options) {
          picker.value = option.value;
          picker.dispatchEvent(new Event("change", { bubbles: true }));
          if (snapshot() !== first) throw Error("Moved at " + option.label);
        }
        if (r.scrollWidth > r.clientWidth + 1)
          throw Error("Horizontal overflow");
        return picker.options.length;
      });
      assert.equal(count, 56);
      assert.equal(await map(), custom);
    }
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      "96 preset hits, shift, swap, undo, escape, conflict, reload, custom slot and 56 kits at 3 sizes passed",
    );
  } finally {
    await browser.close();
  }
}
