import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { loadPlaywright } from "../../../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const routes = readFileSync(new URL("routes.csv", import.meta.url));
const expected =
  [
    ["fern", "a", "about"],
    ["fern", "b", "book"],
    ["moss", "a", "access"],
  ]
    .map(
      ([site, from, to]) =>
        '"https://' +
        site +
        ".example/" +
        from +
        '","https://' +
        site +
        ".example/" +
        to +
        '",301,FALSE,FALSE,FALSE,FALSE',
    )
    .join("\r\n") + "\r\n";
for (const [engine, width, host] of [
  [chromium, 1366, "composer"],
  [webkit, 390, "maestro"],
  [chromium, 320, "composer"],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(8000);
    await page.goto("https://" + host + ".loftwah.com/migration-map/", {
      waitUntil: "networkidle",
    });
    await page.context().setOffline(true);
    const id = (name) => page.locator("#" + name);
    const load = async (name, buffer) => {
      await id("file").setInputFiles({ name, buffer, mimeType: "text/plain" });
    };
    const save = async (name) => {
      const [d] = await Promise.all([
        page.waitForEvent("download"),
        id(name).click(),
      ]);
      return readFileSync(await d.path());
    };
    page.on("dialog", (d) => d.accept());
    await page.locator("#import summary").click();
    await load("routes.csv", routes);
    await id("counts").filter({ hasText: "4 entries" }).waitFor();
    assert(await id("bulk").isDisabled());
    assert.match(await id("counts").innerText(), /2 blocked/);
    await page.locator("#list button").nth(1).press("Enter");
    await id("action").selectOption("exclude");
    await id("reason").fill(
      "Duplicate of Fern A. Keep the first address from the reviewed site map.",
    );
    const plan = await save("plan");
    assert.equal((await save("bulk")).toString(), expected);
    await id("sample").click();
    await id("counts").filter({ hasText: "5 entries" }).waitFor();
    await load("revised.json", plan);
    await id("counts").filter({ hasText: "4 entries" }).waitFor();
    assert.deepEqual(await save("plan"), plan);
    assert.equal((await save("bulk")).toString(), expected);
    console.log(
      host,
      width,
      "two blocked rows, one correction, three distinct moves on reopen",
    );
  } finally {
    await browser.close();
  }
}
