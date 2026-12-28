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
      const native = page.locator("#native");
      await native.locator("summary").first().click();
      const checks = native.locator("li");
      assert.equal(await checks.count(), 11);
      assert.equal(await checks.filter({hasText:"Code first 1"}).count(), 1);
      assert.match(await checks.nth(2).innerText(), /investigate/);
      await native.locator("summary").nth(1).click();
      assert.match(await native.innerText(), /12 reads/);
      await page.locator("#academy summary").click();
      assert.equal(await page.locator("#academy .checks li").count(), 9);
      assert.match(await page.locator("#academy code").innerText(), /Moss: 0/);
      assert.equal(await page.locator("#academy .checks li a").count(), 6);
      if (output && width === 320)
        await page
          .locator("#academy")
          .screenshot({
            path: output + "/watchci-academy-" + engine.name() + ".png",
          });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      const download = await page.request.get(
        new URL("/benchmarks/watch-ci.json", origin).href,
      );
      assert.equal((await download.json()).academy.readyAfterPause, false);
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
      const branch = page.getByLabel("Branch or PR (#42)", { exact: true });
      await branch.fill("main'; echo bad");
      assert.equal(await page.locator("[data-copy]").isDisabled(), true);
      await branch.fill("lab/tenant-check");
      await page.locator("[data-logs]").check();
      await page.locator("[data-metadata]").check();
      await page.locator("[data-mode]").selectOption("mcp");
      assert.equal(
        await page.locator("[data-command]").innerText(),
        "node scripts/watch-ci.mjs mcp 'rust-lang/rustlings' 'lab/tenant-check' 'rust.yml' 'fmt' --gh-metadata --gh-logs",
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
