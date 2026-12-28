// Signed-out interaction checks, without draws, uploads or account changes.
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2] || "http://127.0.0.1:4381").origin;
const spin = process.argv[3] || origin + "/spin";
for (const [engine, width] of [
  [chromium, 1280],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width, height: width === 320 ? 568 : 900 },
      reducedMotion: "reduce",
      isMobile: width < 900,
      hasTouch: width < 900,
      colorScheme: width === 390 ? "dark" : "light",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(15000);
    const el = (name) => p.locator("[data-" + name + "]");
    const use = (node) => (width < 900 ? node.tap() : node.press("Enter"));
    const shot = async (name) => {
      if (process.env.SPIN_PROOF)
        await p.screenshot({
          path: process.env.SPIN_PROOF + "/" + width + "-" + name + ".jpg",
        });
    };
    await p.goto(spin);
    await p.locator("[data-spin-hub]:enabled").waitFor();
    await use(el("pack-badge"));
    const checks = el("lineup-list").locator("input");
    const total = await checks.count();
    assert(total > 2);
    await checks.last().uncheck();
    await checks.last().check();
    await checks.first().uncheck();
    await shot("exclude");
    await use(el("lineup-apply"));
    assert(
      (await el("pack-badge").textContent()).includes(
        String(total - 1) + " choices",
      ),
    );
    await use(el("pack-badge"));
    assert.equal(await checks.first().isChecked(), false);
    await use(el("lineup-all"));
    await use(el("lineup-apply"));
    assert((await el("pack-badge").textContent()).includes(total + " choices"));
    await use(el("open-deck").first());
    await p.locator("#sp-density").selectOption("7");
    const act = (action) => use(p.locator('#sp16 [data-do="' + action + '"]'));
    const steps = () =>
      p
        .locator('#sp-steps [aria-pressed="true"]')
        .evaluateAll((keys) => keys.map((key) => +key.dataset.step));
    const original = await steps();
    await act("spread");
    assert.deepEqual(await steps(), [0, 2, 4, 6, 9, 11, 13]);
    await act("earlier");
    assert.deepEqual(await steps(), [1, 3, 5, 8, 10, 12, 15]);
    await shot("rotate");
    assert(
      await p
        .locator("#sp16")
        .evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    );
    await act("undo");
    await act("undo");
    assert.deepEqual(await steps(), original);
    await p.goto(origin + "/top-nine");
    await el("nine-preview").waitFor();
    const labels = [
      "Dune",
      "Arrival",
      "Alien",
      "Heat",
      "Jaws",
      "Primer",
      "Clue",
      "Moon",
      "Up",
    ];
    assert(await el("nine-swap").isDisabled());
    await use(el("nine-paste-shortcut"));
    await el("list-text").waitFor();
    await el("list-text").fill(labels.join("\n"));
    await use(el("list-fill"));
    await use(el("nine-swap"));
    const tile = (i) => el("nine-edit-slot").nth(i);
    const titles = () =>
      el("object").evaluateAll((fields) => fields.map((n) => n.value));
    await use(tile(0));
    await shot("swap");
    await use(tile(8));
    assert.equal((await titles())[8], labels[0]);
    await use(tile(3));
    await use(tile(5));
    await use(el("nine-undo"));
    await use(el("nine-undo"));
    assert.deepEqual(await titles(), labels);
    await use(el("nine-redo"));
    assert.equal((await titles())[8], labels[0]);
    await use(tile(3));
    await use(tile(8));
    assert(await el("nine-redo").isDisabled());
    await use(el("nine-swap"));
    assert.equal(await tile(3).getAttribute("aria-label"), "Edit item 4: Dune");
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      width,
      "lineup, bar rotation, tile swaps and history passed",
    );
  } finally {
    await browser.close();
  }
}
