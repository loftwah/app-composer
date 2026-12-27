// Import the retained candidates through the existing Init confirmation screen.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadPlaywright } from "../../../scripts/lib/playwright.mjs";
import { validateSpec } from "../../../src/lib/spec.mjs";

const { chromium, webkit } = await loadPlaywright();
const path = resolve(process.argv[2]);
const url = new URL("/init", process.argv[3]);
assert(
  ["https://composer.loftwah.com", "https://maestro.loftwah.com"].includes(
    url.origin,
  ) || url.hostname === "127.0.0.1",
);
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width, height: 860 },
      reducedMotion: "reduce",
      hasTouch: width < 500,
    });
    p.setDefaultTimeout(10000);
    await p.route("**/*", (r) =>
      ["GET", "HEAD"].includes(r.request().method()) ? r.continue() : r.abort(),
    );
    await p.goto(url.href, { waitUntil: "domcontentloaded" });
    const title = p.locator("#init-form:not([inert]) [name=title]");
    await title.fill("Keep this draft");
    const get = async () => {
      const [file] = await Promise.all([
        p.waitForEvent("download"),
        p.locator("#download").click(),
      ]);
      return JSON.parse(readFileSync(await file.path()));
    };
    for (const name of ["left", "right"]) {
      const input = join(path, name + ".json");
      const spec = validateSpec(JSON.parse(readFileSync(input)));
      await p
        .locator("#import")
        .setInputFiles({
          name: "event.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(spec)),
        });
      await p.locator("#replace-import").waitFor();
      assert.equal(await title.inputValue(), "Keep this draft");
      await p
        .locator("#import-review")
        .screenshot({ path: join(path, name + "-" + width + ".png") });
      if (name === "left") {
        await p.locator("#cancel-import").click();
        assert.equal(await title.inputValue(), "Keep this draft");
        continue;
      }
      await p.locator("#replace-import").click();
      assert.deepEqual(await get(), spec);
      await p.locator("#save-draft").click();
      await p.waitForFunction(
        (t) =>
          JSON.parse(localStorage.getItem("composer:init:v1"))?.config.title ===
          t,
        spec.config.title,
      );
      await p.reload();
      await title.waitFor();
      assert.deepEqual(await get(), spec);
      const text = await p.locator("#prompt").textContent();
      assert.deepEqual(
        JSON.parse(
          text.split("Specification (version 2):\n")[1].split("\n\n")[0],
        ),
        spec,
      );
      writeFileSync(join(path, "handoff-" + width + ".txt"), text);
      console.log(
        width,
        "cancel preserved the draft, selected title restored after reload, exact handoff and export",
      );
    }
  } finally {
    await browser.close();
  }
}
