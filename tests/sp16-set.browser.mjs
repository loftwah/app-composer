// Exercise the actual UI, including the packaged offline installation.
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4417/sp16/";
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 140));
    });
    p.setDefaultTimeout(9000);
    const q = (s) => p.locator("#sp16 " + s);
    const tab = (k) => q("[data-view=" + k + "]").click();
    const act = (k) => q("[data-do=" + k + "]").click();
    const download = async (k) => {
      const [d] = await Promise.all([p.waitForEvent("download"), act(k)]);
      return readFile(await d.path());
    };
    await p.goto(base);
    await tab("jam");
    await q("#sp-band").selectOption("3");
    await q("#sp-bandStart").fill("5");
    await q("#sp-bandBars").fill("2");
    await act("backing");
    await act("join");
    await tab("beats");
    await q("#sp-rate").selectOption("48000");
    await q("#sp-bits").selectOption("24");
    const outputs = [];
    for (const name of ["drums", "bandOnly", "wav"]) {
      const buf = await download(name);
      assert.equal(buf.readUInt32LE(24), 48000);
      assert.equal(buf.readUInt16LE(34), 24);
      assert.equal(buf.length, 44 + 6 * Math.round((48000 * 480) / 93));
      assert.ok(buf.readIntLE(6002, 3) || buf.readIntLE(6008, 3));
      outputs.push(buf);
    }
    assert.ok(!outputs[0].equals(outputs[1]) && !outputs[2].equals(outputs[1]));
    await act("stop");
    await tab("feel");
    await q("#sp-takeBars").selectOption("1");
    await act("take");
    await p.keyboard.press("z");
    await p.waitForTimeout(500);
    await p.keyboard.press("x");
    await p.waitForTimeout(2300);
    await tab("beats");
    const beat = JSON.parse(await download("json"));
    assert.equal(beat.patterns[0].hits.length, 2);
    assert.equal(beat.patterns[0].length, 16);
    assert.equal(beat.bandStart, 4);
    assert.equal(beat.bandBars, 2);
    await act("stop");
    await tab("edit");
    await q("#sp-file").setInputFiles(
      ["Snare", "Kick"].map((name) => ({
        name: name + ".wav",
        mimeType: "audio/wav",
        buffer: outputs[0],
      })),
    );
    await p.waitForFunction(() =>
      document.querySelector("#sp-msg").textContent.includes("Loaded 2"),
    );
    await q("#sp-zoom").selectOption("8");
    await act("zero");
    await tab("beats");
    await q("#sp-name").fill("Rehearsal");
    await act("storeKit");
    await q("#sp-personal").selectOption("Rehearsal");
    const kit = JSON.parse(await download("portable"));
    assert.equal(kit.kitOnly, true);
    assert.equal(kit.project.pads[0].name, "Kick.wav");
    assert.equal(kit.project.pads[1].name, "Snare.wav");
    assert.equal(kit.project.patterns[0].hits.length, 0);
    await q("#sp-kit").selectOption("2");
    await act("useKit");
    await p.waitForFunction(() =>
      document
        .querySelector("[data-hit='0'] b")
        .textContent.includes("Kick.wav"),
    );
    const saved = JSON.parse(await download("json"));
    assert.deepEqual(saved.patterns, beat.patterns);
    await act("offline");
    await p.waitForFunction(() =>
      document.querySelector("#sp-msg").textContent.includes("Bookmark"),
    );
    await p.context().setOffline(true);
    await p.goto(new URL("/sp16/", base).href);
    await q('[data-hit="0"]').waitFor();
    await p.keyboard.press("z");
    await act("play");
    await act("panic");
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      "section WAVs, 24-bit 48k, take, sample mapping, kit recall, offline playback and panic passed",
    );
  } finally {
    await b.close();
  }
}
