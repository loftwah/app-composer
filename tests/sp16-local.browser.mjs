// Synthetic practice clicks with an unambiguous 120 BPM pulse.
import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const url = process.argv[2] || "http://127.0.0.1:4416/sp16/";
const rate = 22050;
const frames = rate * 10;
const wav = Buffer.alloc(44 + frames * 2);
wav.write("RIFF");
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(frames * 2, 40);
for (let i = 0; i < frames; i++) {
  const t = (i / rate) % 0.5;
  wav.writeInt16LE(
    Math.round(Math.sin(t * 4000) * Math.exp(-t * 42) * 18000),
    44 + 2 * i,
  );
}
const api = await loadPlaywright();
for (const name of ["chromium", "webkit"]) {
  const browser = await api[name].launch();
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(url);
    const click = (s) => p.locator(s).click();
    await click("#sp16 [data-view=jam]");
    await click("#jam-local summary");
    await p
      .locator("#jam-local input[type=file]")
      .setInputFiles({ name: "pulse.wav", mimeType: "audio/wav", buffer: wav });
    await p.locator("#jam-wave").waitFor({ state: "visible" });
    const estimate = +(await p.locator("#jam-bpm").inputValue());
    assert.ok(Math.abs(estimate - 120) <= 1, String(estimate));
    await p.locator("#jam-speed").selectOption(".75");
    await click("#jam-set");
    assert.match(await p.locator("#sp-lcd").innerText(), /90 BPM/);
    const time = () =>
      p.locator("#jam-local audio").evaluate((a) => a.currentTime);
    const seek = async (f) => {
      const box = await p.locator("#jam-wave").boundingBox();
      await p.mouse.click(box.x + box.width * f, box.y + box.height / 2);
    };
    await seek(0.15);
    await click("#jam-in");
    const start = await time();
    assert.ok(start > 1.4 && start < 1.6, String(start));
    await seek(0.21);
    const end = await time();
    await click("#jam-out");
    await click("#jam-loop");
    await click("#jam-cue");
    await click("#jam-ahead");
    assert.ok(Math.abs((await time()) - start - 0.02) < 0.005);
    if (process.env.SP16_RENDER)
      await p.screenshot({
        path: process.env.SP16_RENDER + "/" + name + "-local.png",
      });
    await p.locator("#jam-local audio").evaluate((a) => a.play());
    let last = start,
      wraps = 0;
    for (let i = 0; i < 36; i++) {
      await p.waitForTimeout(65);
      const t = await time();
      if (t < last - 0.2) wraps++;
      assert.ok(t >= start - 0.05 && t < end + 0.2, String(t));
      last = t;
    }
    assert.ok(wraps >= 2, String(wraps));
    await p.keyboard.press("Shift+Escape");
    assert.ok(await p.locator("#jam-local audio").evaluate((a) => a.paused));
    await click("#jam-clear");
    assert.equal(await p.locator("#jam-local audio").getAttribute("src"), null);
    assert.deepEqual(errors, []);
    console.log(name, { estimate, start, end, wraps });
  } finally {
    await browser.close();
  }
}
