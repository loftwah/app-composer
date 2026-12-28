import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const [origin, output] = process.argv.slice(2);
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      await page.goto(new URL("/benchmarks/watch-ci", origin).href);
      await page.locator("[data-demo]").waitFor({ timeout: 10000 });
      for (const id of ["0", "1"]) {
        await page.locator("[data-case]").selectOption(id);
        for (const result of [
          "investigate",
          "repeat",
          "paused",
          "stale",
          "repeat",
          "recovered",
          "healthy",
        ]) {
          await page.locator("[data-next]").click();
          const last = page.locator("[data-steps] li").last();
          await last.waitFor();
          assert.match(await last.innerText(), new RegExp(result + "$"));
          assert.match(
            await page.locator("[data-score]").innerText(),
            /Cases 1$/,
          );
        }
        assert.equal(
          await page.locator("[data-score]").innerText(),
          "Clear · Active checks 6 · Cases 1",
        );
      }
      await page.locator("[data-reset]").click();
      assert.equal(await page.locator("[data-steps] li").count(), 0);
      const branch = page.getByLabel("Branch", { exact: true });
      await branch.fill("main'; echo bad");
      assert.equal(await page.locator("[data-copy]").isDisabled(), true);
      await branch.fill("lab/tenant-check");
      await page.locator("[data-logs]").check();
      await page.locator("[data-mode]").selectOption("mcp");
      assert.equal(
        await page.locator("[data-command]").innerText(),
        "node scripts/watch-ci.mjs mcp 'rust-lang/rustlings' 'lab/tenant-check' 'rust.yml' 'fmt' --gh-logs",
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (output && width === 320)
        await page
          .locator("[data-recipe]")
          .screenshot({ path: output + "/watchci-" + engine.name() + ".png" });
      assert.deepEqual(errors, []);
      console.log(engine.name(), width, "passed");
    }
  } finally {
    await browser.close();
  }
}
