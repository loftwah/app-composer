import assert from "node:assert/strict";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const url = process.argv[2] || "http://localhost:4481/spin";
for (const [engine, width, height] of [
  [webkit, 390, 844],
  [chromium, 320, 568],
  [webkit, 360, 680],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    const locator = (name) => page.locator("[data-" + name + "]");
    await page.locator("[data-spin-hub]:enabled").waitFor();
    const rect = async (name) => locator(name).boundingBox();
    assert((await rect("wheel")).width >= 236);
    assert((await rect("pack-badge")).height >= 44);
    const result = await rect("result");
    assert(
      result.y + result.height <= height,
      "The result must be visible at first load",
    );
    await locator("pack-badge").tap();
    await locator("lineup").waitFor();
    assert((await locator("lineup-list").locator("li").count()) >= 2);
    await page.getByRole("button", { name: "Close choices" }).tap();
    await locator("edit-choices").tap();
    const last = locator("choices-list").locator("input[type=text]").last();
    await last.tap();
    // Simulate a keyboard reducing available height. Check before typing anything.
    await page.setViewportSize({ width, height: height - 260 });
    await page.waitForFunction(() => {
      const field = document.querySelector(
        "[data-choices-list] li:last-child input[type=text]",
      );
      if (!field || document.activeElement !== field) return false;
      const list = field.closest("ol").getBoundingClientRect();
      const r = field.getBoundingClientRect();
      return (
        r.top >= list.top &&
        r.bottom <= Math.min(innerHeight, list.bottom) &&
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) ===
          field
      );
    });
    await last.fill("Fictional café");
    await page.setViewportSize({ width, height });
    await locator("editor-done").tap();
    await locator("wheel-editor").waitFor({ state: "hidden" });
    const stage = await rect("home-stage");
    assert(
      stage.y >= 0 && stage.y + stage.height <= height,
      "Return to the visible wheel",
    );
    assert.equal(await last.inputValue(), "Fictional café");
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await locator("wheel-options").tap();
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      const sound = locator("test-sound");
      const colors = await sound.evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.color, style.backgroundColor];
      });
      assert.equal(colors[0], "rgb(26, 10, 53)");
      assert(["rgb(91, 255, 241)", "rgb(255, 255, 255)"].includes(colors[1]));
    }
    // An unavailable audio device must not look like a successful sound check.
    await page.addInitScript(() => {
      window.AudioContext = undefined;
      window.webkitAudioContext = undefined;
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-spin-hub]:enabled").waitFor();
    const speaker = (await locator("mute").isVisible())
      ? locator("mute")
      : locator("sound");
    const previousResult = await locator("result").textContent();
    const label = await locator("result-label").textContent();
    await speaker.tap();
    assert(await locator("test-sound").isDisabled());
    await speaker.tap();
    assert.match(await locator("sound-status").textContent(), /didn’t start/);
    assert(await locator("test-sound").isEnabled());
    assert.equal(await locator("result-label").innerText(), "Audio didn’t start");
    assert(await locator("result-label").isVisible());
    assert.equal(await locator("result").textContent(), previousResult);
    await speaker.tap();
    assert.equal(await locator("result-label").textContent(), label);
    assert.deepEqual(errors, []);
    console.log(
      width,
      height,
      "choice list, keyboard resize, Done and wheel passed",
    );
  } finally {
    await browser.close();
  }
}
