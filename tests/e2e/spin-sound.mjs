import assert from "node:assert/strict";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE ?? "playwright"
);
const host = process.argv[2] ?? "http://127.0.0.1:4481/spin";
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 320],
  [chromium, 1440],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      isMobile: width < 500,
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(7500);
    await page.addInitScript(() => {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      // Keep the native graph, clock and resume behaviour. Silence only this test's output.
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (target, ...rest) {
        if (target === this.context.destination) {
          const mute = this.context.createGain();
          mute.gain.value = 0;
          connect.call(mute, target);
          return connect.call(this, mute, ...rest);
        }
        return connect.call(this, target, ...rest);
      };
      window.clips = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        start.apply(this, args);
        window.clips.push(this.buffer.duration);
      };
      window.tones = 0;
      window.AudioContext = class extends Audio {
        constructor() {
          super();
          window.audioTest = this;
        }
        createOscillator() {
          window.tones++;
          return super.createOscillator();
        }
      };
    });
    const get = (name) => page.locator("[data-" + name + "]");
    const press = (name) => get(name)[width < 500 ? "tap" : "click"]();
    await page.goto(host + "?display=slots", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-spin-now]:enabled");
    await press("spin-now");
    await page.waitForFunction(() => window.tones >= 8, null, { timeout: 900 });
    await page.goto(host, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-spin-now]:enabled");
    await press("wheel-options");
    await press("test-sound");
    await page.waitForFunction(() => window.tones === 7);
    assert.match(await get("sound-status").textContent(), /media volume/);
    await page.evaluate(() => window.audioTest.suspend());
    await press("test-sound");
    await page.waitForFunction(() => window.tones === 14);
    assert.equal(await page.evaluate(() => window.audioTest.state), "running");
    if (process.env.SPIN_CAPTURE) {
      await get("test-sound").evaluate((el) =>
        el.scrollIntoView({ block: "center" }),
      );
      await page.screenshot({
        path: process.env.SPIN_CAPTURE + width + ".jpg",
      });
    }
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const board = get("console");
    await board.locator("[data-win-choice]").focus();
    await board.locator("[data-win-choice]").selectOption("horn");
    await get("quick-volume").fill("0");
    await press("test-sound");
    await page.waitForFunction(() =>
      document.querySelector("[data-sound-status]").textContent.includes("zero"),
    );
    assert.equal(await page.evaluate(() => window.tones), 14);
    assert.deepEqual(await page.evaluate(() => window.clips), []);
    await get("quick-volume").fill("60");
    await press("test-sound");
    await page.waitForFunction(() => window.clips.length === 1);
    assert(Math.abs((await page.evaluate(() => window.clips[0])) - 1.986) < 0.12);
    assert.match(await get("sound-status").textContent(), /Air horn/);
    await board.locator("[data-win-choice]").selectOption("arcade-0");
    await press("test-sound");
    await page.waitForFunction(() => window.tones === 19);
    assert.match(await get("sound-status").textContent(), /Level up/);
    await board.locator("[data-reset-pad]").click();
    await press("test-sound");
    await page.waitForFunction(() => window.tones === 26);
    await press("sound");
    assert(await get("test-sound").isDisabled());
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-spin-now]:enabled");
    assert.equal(await get("sound").getAttribute("aria-pressed"), "false");
    await press("wheel-options");
    await page.evaluate(() => {
      window.AudioContext = window.webkitAudioContext = undefined;
    });
    await press("sound");
    await press("test-sound");
    await page.waitForFunction(() =>
      document
        .querySelector("[data-sound-status]")
        .textContent.includes("didn’t start"),
    );
    assert.equal(await page.evaluate(() => window.tones), 0);
    assert.deepEqual(errors, []);
    console.log(
      width,
      "cold launch, win previews, zero volume, resume, muted reload and unsupported audio passed",
    );
  } finally {
    await browser.close();
  }
}
