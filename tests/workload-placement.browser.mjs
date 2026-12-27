import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = process.argv[2] || "http://127.0.0.1:4321";
const output = process.argv[3] || "output/playwright/placement";
await mkdir(output, { recursive: true });
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    for (const [width, theme] of [
      [390, "light"],
      [320, "dark"],
      [1440, "dark"],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height: 860 },
        reducedMotion: "reduce",
      });
      const label = engine.name() + "-" + width + "-" + theme;
      await page.addInitScript(
        (value) => localStorage.setItem("composer-theme", value),
        theme,
      );
      await page.goto(origin + "/platform#hosting", {
        waitUntil: "domcontentloaded",
      });
      await page.locator('a[href="/platform/placement"]').press("Enter");
      await page.waitForURL("**/platform/placement");
      await page.locator("#example").waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      await page.locator("#evidence summary").press("Enter");
      assert(await page.locator("#evidence details p").first().isVisible());
      await page.locator("#evidence").evaluate((el) => el.scrollIntoView());
      await page.screenshot({ path: output + "/" + label + "-story.png" });
      await page.context().setOffline(true);
      const choices = [
        "Keep and register",
        "Simplify in place",
        "Integrate the public part",
        "Test a Workers migration",
        "Gather evidence",
      ];
      for (const [index, choice] of choices.entries()) {
        await page.locator("#example").selectOption({ index: index + 1 });
        await page
          .getByText(choice, { exact: true })
          .first()
          .waitFor({ timeout: 4000 });
        assert.equal(await page.locator("#verdict").textContent(), choice);
      }
      await page.locator("#example").selectOption({ index: 4 });
      await page.locator('[data-question="controls"]').selectOption("no");
      assert.equal(
        await page.locator("#verdict").textContent(),
        "Repair the gap",
      );
      await page.locator("#worksheet summary").press("Enter");
      await page.locator("[data-note]").first().fill("Trail team");
      const pending = page.waitForEvent("download");
      await page.locator("#download-plan").click();
      const path = output + "/" + label + ".json";
      await (await pending).saveAs(path);
      const result = JSON.parse(await readFile(path, "utf8"));
      assert.equal(result.notes[0].notes, "Trail team");
      assert.equal(result.questions[1].answer, "no");
      assert.equal(result.result, "Repair the gap");
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await page.locator("#worksheet").evaluate((el) => el.scrollIntoView());
      await page.screenshot({ path: output + "/" + label + ".png" });
      await page.close();
      console.log(label, "passed");
    }
  } finally {
    await browser.close();
  }
}
