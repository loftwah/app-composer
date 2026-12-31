// Local mockups only. Keep the public page and its controls unchanged.
const { chromium, webkit } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const { writeFileSync, mkdirSync } = require("node:fs");
const assert = require("node:assert/strict");
const { join } = require("node:path");
const rows = require("./sample.json");

async function run(out) {
  mkdirSync(out, { recursive: true });
  const checks = [];
  for (const [name, engine, width] of [
    ["WebKit", webkit, 390],
    ["Chromium", chromium, 320],
    ["Chromium", chromium, 1440],
  ]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        colorScheme: "dark",
      });
      const revision = async () =>
        (
          await (
            await page.request.get("https://maestro.loftwah.com/build.json")
          ).json()
        ).commit;
      const commit = await revision();
      await page.goto("https://maestro.loftwah.com/", {
        waitUntil: "domcontentloaded",
      });
      await page.evaluate(() => document.fonts.ready);
      const span = page.locator("a.brand .brand-copy > span").first();
      assert.equal(await span.innerText(), "Maestro");
      for (const [index, { q }] of rows.entries()) {
        const data = await span.evaluate((el, label) => {
          el.textContent = label;
          const rect = el.getBoundingClientRect();
          const controls = [
            ...document.querySelectorAll("header :is(summary,a,button)"),
          ]
            .filter((c) => !c.contains(el))
            .map((c) => c.getBoundingClientRect())
            .filter(
              (t) =>
                t.width > 0 &&
                t.left > rect.left &&
                t.top < rect.bottom &&
                t.bottom > rect.top,
            );
          if (!controls.length) throw Error("No adjacent header control");
          const gap = Math.min(...controls.map((t) => t.left)) - rect.right;
          return {
            label,
            gapPx: Number(gap.toFixed(2)),
            pageOverflow: document.documentElement.scrollWidth > innerWidth,
          };
        }, q);
        const file = name + width + "-" + index + ".png";
        checks.push({
          commit,
          name,
          version: browser.version(),
          width,
          ...data,
          file,
        });
        await page.screenshot({
          path: join(out, file),
          clip: { x: 0, y: 0, width, height: 94 },
        });
      }
      assert.equal(await revision(), commit);
    } finally {
      await browser.close();
    }
  }
  assert.equal(new Set(checks.map((c) => c.commit)).size, 1);
  writeFileSync(
    join(out, "layout.json"),
    JSON.stringify(checks, null, 2) + "\n",
  );
}
run(process.argv[2]).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
