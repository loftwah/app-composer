import assert from "node:assert/strict";
import { PNG } from "pngjs";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

const paths = {
  "/share/experiences/one-must-go": ["[data-omg-input]"],
  "/share/experiences/wrong-answers": ["#wa-answer"],
  "/share/experiences/hot-take-factory": ["#ht-answer"],
  "/share/experiences/twenty-one-questions": ["#tq-custom-prompts"],
  "/share/experiences/developer-type": ["#persona-draft-title"],
  "/share/experiences/language-type": ["#persona-draft-title"],
  "/share/experiences/tier-list": ["#tier-title"],
  "/play": ['[data-play="top-nine"] + nav a', '[data-play="spin"] + nav a'],
  "/top-nine": [".nine-editor .exhibition-objects input:visible"],
  "/spin": ["[data-variants] a", "[data-quick-cut]"],
  "/share": [".gallery-picks a[aria-current]", ".gallery-picks a:not([aria-current])"],
  "/discover": [".discovery-feed-all"],
  "/apps": [".directory-search input"],
  "/prompts": ["button[data-copy-completed]:visible"],
  "/get-ready": [".agent-entry a.button"]
};

function luminance(rgb) {
  return rgb.slice(0, 3).map(c => c / 255).reduce((sum, c, i) =>
    sum + [.2126, .7152, .0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4), 0);
}

// Sample the rendered surface above and below the lettering. Taking the median
// avoids borders, small icons, the caret and underlined navigation text.
function contrast(bytes, color) {
  const { width, height, data } = PNG.sync.read(bytes);
  const ink = luminance(color);
  const ratios = [];
  for (const x of [.18, .32, .46, .6, .74, .82]) {
    for (const y of [.19, .24, .76, .81]) {
      const i = 4 * (Math.floor(height * y) * width + Math.floor(width * x));
      const bg = luminance([...data.slice(i, i + 3)]);
      ratios.push((Math.max(ink, bg) + .05) / (Math.min(ink, bg) + .05));
    }
  }
  return ratios.sort((a, b) => a - b)[Math.floor(ratios.length / 2)];
}

async function check(browser, width, [path, selectors]) {
  const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: "reduce" });
  try {
    page.setDefaultTimeout(12000);
    const response = await page.goto(process.argv[2] + path, { waitUntil: "domcontentloaded" });
    if (path === "/share") await page.click(".gallery-more > summary");
    assert.equal(response.status(), 200, path);
    if (path === "/get-ready") assert.equal(new URL(page.url()).pathname, "/ready");
    await page.evaluate(() => document.fonts.ready);
    for (const selector of selectors) {
      const target = page.locator(selector).first();
      if (path.startsWith("/share/experiences/")) {
        const details = target.locator("xpath=ancestor::details[1]");
        if (await details.count()) await details.locator(":scope > summary").click();
      }
      await target.waitFor();
      if (path === "/top-nine" || path.startsWith("/share/experiences/")) await target.fill("A new entry");
      for (const theme of ["dark", "light"]) {
        await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
        await page.mouse.move(1, 1);
        await target.evaluate(e => e.blur());
        const ratios = [];
        for (const state of ["rest", "keyboard", "hover", "pressed"]) {
          if (state === "keyboard") {
            await page.keyboard.press("Tab");
            await target.focus();
            assert(await target.evaluate(e => e.matches(":focus-visible")), selector);
          }
          if (state === "hover") {
            await target.evaluate(e => e.blur());
            await target.hover();
          }
          if (state === "pressed") await page.mouse.down();
          const bytes = await target.screenshot({ animations: "disabled" });
          const color = await target.evaluate(e => getComputedStyle(e).color.match(/\d+/g).map(Number));
          const ratio = contrast(bytes, color);
          ratios.push(ratio.toFixed(2));
          assert(ratio >= 4.5, [path, selector, width, theme, state, ratio.toFixed(2)].join(" "));
          if (state === "pressed") {
            await page.mouse.move(1, 1);
            await page.mouse.up();
          }
        }
        console.log(width, path, selector, theme, ratios.join("/"));
      }
    }
  } finally {
    await page.close();
  }
}

for (const [engine, width] of [[chromium, 1440], [webkit, 390], [chromium, 320]]) {
  const browser = await engine.launch();
  try {
    const entries = Object.entries(paths);
    while (entries.length) await Promise.all(entries.splice(0, 3).map(entry => check(browser, width, entry)));
  } finally {
    await browser.close();
  }
}
