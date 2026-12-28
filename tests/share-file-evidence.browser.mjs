import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const [origin, output] = process.argv.slice(2);
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(9000);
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
    async function shot(id) {
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        id,
      );
      if (output)
        await page.screenshot({
          path: output + "/search-" + id + "-" + width + ".png",
        });
    }
    const base = origin + "/share/library";
    const api = async (url) => {
      const response = await page.request.get(
        url + "&format=json&source=files",
      );
      assert.match(response.headers()["cache-control"], /no-store/);
      return response.json();
    };
    const results = page.locator(".results article");
    await page.goto(base + "?project=spin");
    const more = page.locator(".filters summary");
    await more.press("Enter");
    await page.locator("[name=where]").selectOption("lettering");
    await page.locator("[name=alpha]").selectOption("opaque");
    await page.locator("[name=q]").fill("where should we eat");
    await more.evaluate((el) => el.scrollIntoView());
    await shot("filters");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await page.waitForURL(
      (url) => url.searchParams.get("where") === "lettering",
    );
    const spin = await api(page.url());
    assert.equal(spin.total, 5);
    assert.equal(await results.count(), spin.total);
    assert.deepEqual(
      await page.locator(".results h2").allTextContents(),
      spin.items.map((item) => item.title),
    );
    assert.equal(await results.first().locator("mark").count(), 4);
    assert.equal(await page.locator(".applied a").count(), 2);
    await shot("spin");
    await page.locator(".copy-results").click();
    const restored = await page.locator(".manual-copy").inputValue();
    await page.goto(restored);
    assert.equal(await results.count(), 5);
    await page.getByRole("link", { name: "Remove Opaque image" }).click();
    await page.waitForURL((url) => !url.searchParams.has("alpha"));
    assert.equal(new URL(page.url()).searchParams.get("where"), "lettering");
    const body = base + "?project=loftwah-pro-bodyboarding&q=wrong+way+right";
    assert.equal((await api(body + "&where=metadata")).total, 0);
    await page.goto(body);
    assert.equal(await results.count(), 1);
    assert.equal(await results.locator("mark").count(), 3);
    await shot("cover");
    const preview = results.locator(".preview");
    await preview.press("Enter");
    await page.locator("dialog[open] img").evaluate((img) => img.decode());
    await page.goBack({ waitUntil: "commit" });
    await page.waitForFunction(() =>
      document.activeElement?.matches(".preview"),
    );
    const splice =
      base + "?alpha=transparent&editable=script&rights=source-cc0";
    await page.goto(splice);
    const versions = await api(splice);
    assert.equal(versions.total, 1);
    assert.equal(versions.items[0].properties.reuse, "unknown");
    assert.equal(
      versions.items[0].properties.transparency,
      "transparent-master",
    );
    await results.locator("summary").click();
    assert.equal(await results.locator("a[href$='.webm']").count(), 2);
    await results.evaluate((el) => el.scrollIntoView());
    await shot("masters");
    await page.goto(
      base + "?q=game+night+or+dinner&where=captions&project=spin",
    );
    assert.equal(await page.locator("[data-match=captions] mark").count(), 4);
    await page.goto(
      base + "?where=lettering&q=game+night+or+dinner&project=spin",
    );
    await page.getByText("Search all text", { exact: true }).click();
    await page.locator("[data-match=captions]").waitFor();
    console.log(
      width,
      "filter, chips, copy, public JSON, lettering, captions, Back and transparent masters passed",
    );
  } finally {
    await browser.close();
  }
}
