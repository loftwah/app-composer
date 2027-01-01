// Supply a local browser bundle of brand-preview-picker.ts. No admin session.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium } = await loadPlaywright();
const picker = readFileSync(process.argv[2], "utf8");
const build = "a".repeat(40);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await context.route("**/*", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: r.request().url().endsWith("/start")
        ? "<button>Choose</button><output></output>"
        : `<link data-composer-brand-version="1" data-composer-build="${build}"><body inert data-brand-selecting><div class="composer-brand-preview"></div><h1>Workflows</h1><span>Field Notse</span><canvas></canvas></body>`,
    }),
  );
  await page.goto("https://fixture.test/start");
  await page.addScriptTag({ content: picker });
  for (const mode of [
    "select",
    "navigate",
    "resize",
    "revision",
    "unsupported",
    "escape",
  ]) {
    await page.evaluate((build) => {
      const output = document.querySelector("output");
      output.textContent = "";
      document.querySelector("button").onclick = () =>
        Picker.pickInPreview(
          {
            screen: "workflows",
            viewport: "Phone",
            note: "Title spelling",
            reference: "mark",
          },
          1,
          build,
          (value, message) =>
            (output.textContent = JSON.stringify({ value, message })),
        );
    }, build);
    const [child] = await Promise.all([
      page.waitForEvent("popup"),
      page.locator("button").click(),
    ]);
    child.setDefaultTimeout(4000);
    await child.getByText(/Select one visible element/).waitFor();
    if (mode === "navigate")
      await child.evaluate(() => history.pushState({}, "", "/different"));
    else if (mode === "resize")
      await child.setViewportSize({ width: 395, height: 844 });
    else if (mode === "revision")
      await child.evaluate(
        () =>
          (document.querySelector("link").dataset.composerBrandVersion = "2"),
      );
    else if (mode === "escape") await child.keyboard.press("Escape");
    else
      await child.locator(mode === "unsupported" ? "canvas" : "span").click();
    await page.waitForFunction(
      () => document.querySelector("output").textContent,
    );
    const result = JSON.parse(await page.locator("output").textContent());
    console.log(mode, result.message);
    if (mode === "select") {
      assert.equal(result.value.point.element, "span");
      assert.equal(result.value.note, "Title spelling");
      assert(!JSON.stringify(result).includes("Notse"));
    } else {
      assert.equal(result.value, null);
      assert.match(
        result.message,
        mode === "escape"
          ? /cancelled/
          : mode === "unsupported"
            ? /unsupported/
            : /changed/,
      );
    }
    if (!child.isClosed()) await child.close();
  }
} finally {
  await browser.close();
}
