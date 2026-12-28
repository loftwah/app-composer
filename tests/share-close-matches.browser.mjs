import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const [origin, output] = process.argv.slice(2);
for (const [browserType, width] of [
  [webkit, 390],
  [chromium, 320],
  [chromium, 1366],
]) {
  const browser = await browserType.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(8500);
    await page.route("**/*", (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    await page.addInitScript(
      (theme) => {
        localStorage.setItem("composer-theme", theme);
        Object.defineProperty(navigator, "clipboard", { value: undefined });
      },
      width === 390 ? "light" : "dark",
    );
    const base = origin + "/share/library?";
    async function shot(id) {
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        id,
      );
      if (output)
        await page.screenshot({
          path: output + "/near-" + id + "-" + width + ".png",
        });
    }
    await page.goto(
      base + "project=loftwah-pro-bodyboarding&q=wrong+way+right",
    );
    const box = await page.locator("select[name=project]").boundingBox();
    assert.ok(box.height >= 44 && box.width >= 240, JSON.stringify(box));
    await shot("project");
    const query =
      "project=spin&kind=image&where=metadata&alpha=opaque&q=Moss+and+Pippa+riding+the+tram";
    await page.goto(base + query);
    const lexical = await (
      await page.request.get(base + query + "&format=json")
    ).json();
    assert.equal(lexical.total, 0);
    assert.deepEqual(lexical.suggestions, []);
    assert.ok(lexical.closeMatches);
    assert.equal(await page.locator(".preview").count(), 0);
    const show = page.getByRole("link", { name: /Show close matches/ });
    await show.waitFor();
    await shot("choice");
    if (width < 500) await show.tap();
    else await show.press("Enter");
    await page.locator(".overlap").waitFor();
    const response = await (
      await page.request.get(origin + lexical.closeMatches)
    ).json();
    assert.deepEqual(response.items, []);
    assert.equal(response.total, 0);
    assert.equal(response.suggestions.length, 1);
    const [near] = response.suggestions;
    assert.deepEqual(near.overlap.missing, ["riding"]);
    assert.match(near.file, /essendon\.jpg$/);
    assert.equal(near.properties.reuse, "unknown");
    assert.equal(
      await page.locator(".preview").getAttribute("data-file"),
      near.file,
    );
    assert.match(await page.locator(".overlap").innerText(), /Missing riding/);
    await shot("results");
    await page.locator(".copy-results").click();
    const url = new URL(await page.locator(".manual-copy").inputValue());
    assert.equal(url.searchParams.get("near"), "1");
    assert.equal(url.searchParams.get("alpha"), "opaque");
    await page.goto(url.href);
    await page.locator(".preview").press("Enter");
    await page.locator("dialog[open] img").evaluate((img) => img.decode());
    await page.goBack({ waitUntil: "commit" });
    await page.waitForFunction(() =>
      document.activeElement?.matches(".preview"),
    );
    await page.getByRole("link", { name: "Hide close matches" }).click();
    await show.waitFor();
    assert.equal(await page.locator(".preview").count(), 0);
    await page.goto(base + query + "&rights=source-cc0&near=1");
    assert.equal(await page.locator(".close-results").count(), 0);
    assert.equal(await page.locator(".preview").count(), 0);
    console.log(
      width,
      box.height,
      "project, opt-in, lexical counts, evidence, preview, Back, copy, rights and no-match passed",
    );
  } finally {
    await browser.close();
  }
}
