import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
import { readFile, copyFile, mkdir } from "node:fs/promises";
const url = process.argv[2] || "http://127.0.0.1:4378/spin";
const { chromium, webkit } = await loadPlaywright();
const out = process.env.SP16_PROOF;
if (out) await mkdir(out, { recursive: true });
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => {
      window.bandNotes = window.drumHits = 0;
      const note = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.bandNotes++;
        return note.apply(this, args);
      };
      const pad = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.drumHits++;
        return pad.apply(this, args);
      };
    });
    const act = async (name) =>
      p.locator("#sp16 [data-do=" + name + "]").click();
    const tab = async (name) =>
      p.locator("#sp16 [data-view=" + name + "]").click();
    await p.goto(url + "?sp16=jam", { waitUntil: "networkidle" });
    for (const [i, bpm] of [86, 112, 174].entries()) {
      await p.locator("#sp-band").selectOption(String(i));
      const start = await p.evaluate(() => [window.bandNotes, window.drumHits]);
      await act("backing");
      await p.waitForFunction((n) => window.bandNotes > n, start[0]);
      assert.equal(await p.evaluate(() => window.drumHits), start[1]);
      assert.match(
        await p.locator("#sp-lcd").innerText(),
        new RegExp(bpm + " BPM"),
      );
      if (i === 0 && out)
        await p.screenshot({
          path: out + "/" + engine.name() + "-drumless.png",
        });
      await p.keyboard.press("z");
      assert.equal(await p.evaluate(() => window.drumHits), start[1] + 1);
      await act("join");
      await p.waitForFunction((n) => window.drumHits > n, start[1] + 1);
      await act("join");
      await act("stop");
      await tab("beats");
      const downloading = p.waitForEvent("download");
      await act("wav");
      const path = await (await downloading).path(),
        wav = await readFile(path);
      const frames = (wav.length - 44) / 4;
      assert.equal(frames, Math.round(((128 * 15) / bpm) * 44100));
      let peak = 0,
        sum = 0;
      for (let j = 44; j < wav.length; j += 2) {
        const v = wav.readInt16LE(j);
        peak = Math.max(peak, Math.abs(v));
        sum += v * v;
      }
      const rms = Math.sqrt(sum / (frames * 2));
      assert.ok(peak < 32000 && rms > 300);
      console.log(engine.name(), { bpm, frames, peak, rms });
      if (out && engine === chromium)
        await copyFile(path, out + "/drumless-" + bpm + ".wav");
      await tab("jam");
      await act("unplug");
    }
    // Verify each popup destination without loading third-party players.
    const opened = [];
    await p.context().route("https://www.youtube.com/**", (r) => {
      opened.push(r.request().url());
      return r.fulfill({ contentType: "text/html", body: "<p>Link check</p>" });
    });
    for (const [i, bpm] of [84, 100, 105, 125, 140, 155].entries()) {
      await p.locator("#jam-video").selectOption(String(i));
      const next = p.context().waitForEvent("page");
      await p.locator("#jam-open").click();
      const tab = await next;
      await tab.waitForLoadState();
      await tab.close();
      assert.match(
        await p.locator("#sp-lcd").innerText(),
        new RegExp(bpm + " BPM"),
      );
    }
    assert.equal(new Set(opened).size, 6);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "six unique popups and tempos passed");
  } finally {
    await b.close();
  }
}
