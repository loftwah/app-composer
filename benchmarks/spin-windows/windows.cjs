const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises");
(async () => {
  for (const channel of ["msedge", "chrome"]) {
    const b = await chromium.launch({ channel, headless: true });
    try {
      const p = await b.newPage({
        viewport: { width: 1366, height: 768 },
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      p.setDefaultTimeout(9500);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript(() => {
        window.tasks = [];
        new PerformanceObserver((list) =>
          tasks.push(...list.getEntries().map((x) => x.duration)),
        ).observe({ type: "longtask", buffered: true });
      });
      const at = (s) => p.locator("[data-" + s + "]"),
        click = (s) => at(s).press("Enter");
      const page = "https://spin.loftwah.com/?example=coin";
      const start = Date.now();
      await p.goto(page);
      await p.locator("[data-stage-replay]:enabled").waitFor();
      const ready = Date.now() - start;
      const rev = (
        await (
          await p.request.get("https://composer.loftwah.com/build.json")
        ).json()
      ).commit;
      const t = Date.now();
      await click("stage-replay");
      await p.locator("[data-share]:enabled").waitFor();
      assert.equal(await at("result").innerText(), "Heads");
      const response = Date.now() - t;
      async function save() {
        await click("share");
        await p.locator("[data-save-image]:enabled").waitFor({ timeout: 6000 });
        const [download] = await Promise.all([
          p.waitForEvent("download"),
          click("save-image"),
        ]);
        const data = await fs.readFile(await download.path());
        assert.deepEqual(
          [data.readUInt32BE(16), data.readUInt32BE(20)],
          [1080, 1350],
        );
        await p.keyboard.press("Escape");
        return data;
      }
      const a = await save();
      await click("spin-solid");
      assert.equal(await at("spin-solid").getAttribute("aria-pressed"), "true");
      assert(a.equals(await save()));
      const stats = await p.evaluate(async () => {
        let frames = [],
          last = performance.now();
        for (let i = 0; i < 63; i++) {
          let x = await new Promise(requestAnimationFrame);
          if (i > 2) frames.push(x - last);
          last = x;
        }
        return {
          dom: performance.getEntriesByType("navigation")[0]
            .domContentLoadedEventEnd,
          heap: performance.memory.usedJSHeapSize,
          longTasks: tasks.length,
          maxTask: Math.max(0, ...tasks),
          idle95: frames.sort((a, b) => a - b)[56],
        };
      });
      await p.reload();
      await p.locator('[data-spin-solid][aria-pressed="true"]').waitFor();
      await click("spin-solid");
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          channel,
          rev,
          version: b.version(),
          ready,
          response,
          bytes: a.length,
          stats,
          reopened: true,
        }),
      );
    } catch (e) {
      console.log(channel, e.message.slice(0, 240));
      process.exitCode = 1;
    } finally {
      await b.close();
    }
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
