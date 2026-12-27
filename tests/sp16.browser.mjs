import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { mkdir, readFile } from "node:fs/promises";
const base = process.argv[2] || "http://127.0.0.1:4378/spin";
const dir = process.env.SP16_PROOF;
if (dir) await mkdir(dir, { recursive: true });
const { chromium, webkit } = await loadPlaywright();
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 160));
    });
    await page.addInitScript(() => {
      window.strikes = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.strikes++;
        return start.apply(this, args);
      };
    });
    const root = page.locator("#sp16");
    const act = (a) => root.locator('[data-do="' + a + '"]').click();
    const tab = (a) =>
      a === "agent" ? act(a) : root.locator('[data-view="' + a + '"]').click();
    const sel = (id, v) => root.locator("#sp-" + id).selectOption(String(v));
    const proof = async (name) => {
      if (dir)
        await page.screenshot({
          path: dir + "/" + engine.name() + "-" + name + ".png",
        });
    };
    await page.goto(base, { waitUntil: "networkidle" });
    assert.equal(await root.count(), 0);
    assert.equal(
      await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .some((r) => r.name.includes("/sp16/")),
      ),
      false,
    );
    await page.locator("[data-open-deck]").first().click();
    await page.locator("[data-studio=pads]").click();
    await root.waitFor();
    await page.waitForFunction(() => document.querySelector("#sp16")?.open);
    await proof("machine");
    const prev = await page.evaluate(() => window.strikes);
    for (const key of "zxcvasdfqwer1234") await page.keyboard.press(key);
    assert.equal(await page.evaluate(() => window.strikes), prev + 16);
    await page.keyboard.down("z");
    await page.keyboard.down("x");
    await page.keyboard.up("z");
    await page.keyboard.up("x");
    await act("repeat");
    await page.keyboard.down("z");
    await page.waitForTimeout(410);
    await page.keyboard.up("z");
    await act("repeat");
    assert.ok((await page.evaluate(() => window.strikes)) >= prev + 21);
    await act("cut");
    await act("layer");
    await sel("length", 2);
    await act("record");
    await page.keyboard.press("z");
    await page.waitForTimeout(330);
    await page.keyboard.press("x");
    await act("overdub");
    await page.keyboard.press("c");
    await act("stop");
    await act("undo");
    await act("redo");
    await act("copy");
    await act("p1");
    await page.locator("#sp-song").fill("AB");
    await act("chain");
    await tab("fx");
    await root.locator("[data-fx=filter]").click();
    await root.locator("#sp-xy").tap();
    await act("clean");
    await tab("spin");
    await sel("spin", "Groove");
    await act("roll");
    await proof("spin");
    await act("reject");
    await tab("jam");
    await page.locator("[data-page=jam] select").selectOption("2");
    await page.locator("#jam-match").click();
    assert.match(await page.locator("#sp-lcd").innerText(), /105 BPM/);
    await proof("along");
    const download = page.waitForEvent("download");
    await tab("beats");
    await act("wav");
    const path = await (await download).path();
    const wav = await readFile(path);
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.ok(wav.subarray(44).some((x) => x !== 0));
    await tab("jam");
    await page
      .locator("[data-page=jam] input[type=file]")
      .setInputFiles({
        name: "practice.wav",
        mimeType: "audio/wav",
        buffer: wav,
      });
    await page
      .locator("audio[controls]")
      .last()
      .evaluate((a) => a.play());
    await page.waitForTimeout(150);
    assert.ok(
      await page
        .locator("[data-page=jam] audio")
        .evaluate((a) => a.currentTime > 0),
    );
    await act("panic");
    assert.ok(
      await page.locator("[data-page=jam] audio").evaluate((a) => a.paused),
    );
    await tab("edit");
    await page
      .locator("#sp-file")
      .setInputFiles({
        name: "private.wav",
        mimeType: "audio/wav",
        buffer: wav,
      });
    await page.waitForFunction(() =>
      document.querySelector("#sp-pads").innerText.includes("private.wav"),
    );
    await act("chop");
    assert.equal(
      await page.locator("[data-hit] b").last().textContent(),
      "Slice 4",
    );
    await proof("sample");
    await tab("beats");
    await page.locator("#sp-name").fill("Friday Night Chaos");
    await act("save");
    await page.waitForFunction(() =>
      document.querySelector("#sp-msg").textContent.includes("Saved"),
    );
    await page.waitForTimeout(250);
    await page.reload({ waitUntil: "networkidle" });
    await page.keyboard.press("Backquote");
    await root.waitFor();
    await page.waitForFunction(() => document.querySelector("#sp16")?.open);
    assert.match(await root.innerText(), /Slice 16/);
    await act("play");
    await act("hide");
    await page.locator("[data-view=slots]").first().click();
    await page.waitForTimeout(350);
    await page.keyboard.press("Backquote");
    await root.waitFor();
    assert.equal(
      await root.locator("[data-do=play]").getAttribute("aria-pressed"),
      "true",
    );
    await act("panic");
    for (const width of [320, 390, 768, 844, 1366]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : 844 });
      for (const v of [
        "pads",
        "edit",
        "jam",
        "beats",
        "library",
        "live",
        "agent",
      ]) {
        await tab(v);
        assert.ok(
          await root.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
          width + " " + v,
        );
      }
      await tab("pads");
      await root.evaluate((e) => (e.scrollTop = 0));
      await proof(String(width));
    }
    assert.deepEqual(errors, []);
    console.log(engine.name(), "passed", wav.length, "WAV bytes");
  } finally {
    await browser.close();
  }
}
