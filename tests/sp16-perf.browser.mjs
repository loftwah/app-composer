import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
const { chromium } = await loadPlaywright();
const browser = await chromium.launch();
const base = process.argv[2] || "https://spin.loftwah.com/";
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  const s = await p.context().newCDPSession(p);
  await s.send("Performance.enable");
  await p.addInitScript(() => {
    window.long = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        window.long.push(Math.round(e.duration));
    }).observe({ type: "longtask", buffered: true });
  });
  await p.goto(base, { waitUntil: "networkidle" });
  async function metrics() {
    const stats = await p.evaluate(() => {
      const resources = performance.getEntriesByType("resource");
      const bytes = (list) =>
        list.reduce((a, r) => a + (r.transferSize || 0), 0);
      return {
        requests: resources.length + 1,
        total: bytes(performance.getEntries()),
        js: bytes(resources.filter((r) => r.name.match(/\.m?js(\?|$)/))),
        css: bytes(resources.filter((r) => r.name.match(/\.css(\?|$)/))),
        dom: document.querySelectorAll("*").length,
        studio: resources.filter((r) => r.name.includes("/sp16/")).length,
        long: window.long,
      };
    });
    return {
      ...stats,
      taskMs: Math.round(
        1000 *
          (await s.send("Performance.getMetrics")).metrics.find(
            (m) => m.name === "TaskDuration",
          ).value,
      ),
    };
  }
  const cold = await metrics();
  console.log("Cold", JSON.stringify(cold));
  assert.equal(cold.studio, 0);
  if (base.startsWith("https://spin.loftwah.com/")) {
    assert.ok(cold.total < 510000 && cold.requests <= 48 && cold.dom < 3800);
  }
  if (!process.argv.includes("--baseline")) {
    await p.keyboard.press("Backquote");
    await p.locator("#sp16[open]").waitFor();
    await p.waitForLoadState("networkidle");
    console.log("Instrument", JSON.stringify(await metrics()));
    await p.locator('[data-hit="0"]').click();
    const result = await p.evaluate(async () => {
      const d = document.querySelector("#sp16"),
        times = [];
      let changes = 0;
      const mo = new MutationObserver((m) => (changes += m.length));
      mo.observe(d, {
        subtree: true,
        attributes: true,
        childList: true,
        characterData: true,
      });
      const start = AudioBufferSourceNode.prototype.start;
      let t;
      AudioBufferSourceNode.prototype.start = function (...args) {
        times.push(performance.now() - t);
        return start.apply(this, args);
      };
      for (let i = 0; i < 32; i++) {
        const code = ["KeyZ", "KeyX", "KeyC", "KeyV"][i % 4];
        t = performance.now();
        for (const type of ["keydown", "keyup"])
          d.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
        await new Promise((r) => setTimeout(r, 38));
      }
      mo.disconnect();
      times.sort((a, b) => a - b);
      return { events: times.length, p50: times[15], p95: times[30], changes };
    });
    console.log("Input dispatch to source.start ms", result);
    assert.equal(result.events, 32);
    assert.ok(result.p95 < 40);
  }
} finally {
  await browser.close();
}
