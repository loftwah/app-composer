import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.argv[2] || "http://localhost:4321/spin";

for (const [engine, width] of [[chromium, 1440], [webkit, 390], [chromium, 320]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      isMobile: width < 500,
      hasTouch: width < 500,
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const at = (name) => page.locator("[data-" + name + "]");
    const activate = (name) => width < 500 ? at(name).tap() : at(name).press("Enter");
    const mode = async (expected) => {
      await page.locator("[data-spin-solid]:visible").waitFor();
      assert.equal(await at("spin-solid").getAttribute("aria-pressed"), String(expected === "solid"));
      const groups = page.locator("[data-spin] .composer-control-material");
      assert.equal(await groups.count(), 5);
      assert.deepEqual(await groups.evaluateAll((items) => items.map((el) => el.dataset.material)), Array(5).fill(expected));
      if (expected === "solid") {
        assert(await groups.evaluateAll((items) => items.every((el) => getComputedStyle(el).backdropFilter === "none")));
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    };
    const save = async () => {
      await activate("share");
      await page.locator("[data-save-image]:enabled").waitFor();
      const [file] = await Promise.all([page.waitForEvent("download"), activate("save-image")]);
      const bytes = await readFile(await file.path());
      assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1080, 1350]);
      await page.keyboard.press("Escape");
      return bytes;
    };
    const url = base + "?example=coin" + (width === 390 ? "&display=slots" : "");
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await mode("system");
    await page.locator("[data-stage-replay]:enabled").waitFor();
    await activate("stage-replay");
    await page.locator("[data-share]:enabled").waitFor();
    assert.equal(await at("result").innerText(), "Heads");
    await activate("session-heading");
    await activate("replay-series");
    for (const round of [1, 2]) {
      await page.waitForFunction((round) =>
        document.querySelector("[data-result]").innerText === "Round " + round + ": Heads", round);
      for (const target of ["home-stage", "result"]) {
        const box = await at(target).boundingBox();
        assert(box.y >= 0 && box.y + box.height <= 844, target + " should be visible during replay");
      }
    }
    await page.waitForFunction(() => document.querySelector("[data-result]").innerText === "Heads");
    const image = await save();
    await activate("spin-solid");
    await mode("solid");
    assert(image.equals(await save()), "changing toolbar style must preserve export bytes");
    await page.reload({ waitUntil: "domcontentloaded" });
    await mode("solid");
    await activate("spin-solid");
    await mode("system");
    assert.deepEqual(errors, []);
    console.log(width, page.url(), image.length, "PNG bytes identical across toolbar modes");
  } finally {
    await browser.close();
  }
}
