import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";
import { unzip } from "../lib/launch-kit/archive.mjs";
import { createHash } from "node:crypto";
const root = process.argv[2] || "http://127.0.0.1:4584";
const browser = await launchLayoutBrowser();
try {
  for (const [width, preset] of [
    [320, "eat-footscray"],
    [390, "slots"],
    [1366, "quakeworld"],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 840 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(18000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const get = (k) => p.locator("[data-" + k + "]");
    await p.goto(root + "/share/spin?poster=" + preset + "#local-wheels", {
      waitUntil: "domcontentloaded",
    });
    await get("post-text").waitFor();
    const url = new URL(await get("post-play").getAttribute("href"));
    assert.equal(
      url.searchParams.get(preset === "slots" ? "display" : "preset"),
      preset,
    );
    await get("post-text").fill("Meet at six");
    await get("post-alt").fill("Artwork for a weekend game");
    const intent = new URL(await get("post-x").getAttribute("href"));
    assert.equal(intent.origin, "https://x.com");
    assert.equal(intent.searchParams.get("text"), "Meet at six\n" + url.href);
    await get("post-text").scrollIntoViewIfNeeded();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({ path: "/tmp/spinpost-" + width + ".png" });
    const pending = p.waitForEvent("download");
    await get("post-save").click();
    const files = unzip(readFileSync(await (await pending).path()));
    const text = (k) => new TextDecoder().decode(files.get(k));
    assert.equal(text("caption.txt"), intent.searchParams.get("text"));
    assert.equal(text("alt.txt"), "Artwork for a weekend game");
    assert.equal(
      JSON.parse(text("source.json")).sha256,
      createHash("sha256").update(files.get("poster.jpg")).digest("hex"),
    );
    await get("poster-search").fill("NOT-A-REAL-WHEEL");
    assert.equal(await p.locator("[data-poster-group]:visible").count(), 0);
    await get("poster-reset").click();
    await get("poster-search").fill("Sunbury");
    assert.equal(await p.locator("[data-poster-group]:visible").count(), 1);
    await p.locator("[data-prepare]:visible").press("Enter");
    assert.match(await get("post-text").inputValue(), /Sunbury/);
    assert(!p.url().includes("Meet"));
    await p
      .locator('[data-prepare="' + preset + '"]')
      .evaluate((b) => b.click());
    assert.equal(await get("post-text").inputValue(), "Meet at six");
    await p.route("**/campaign/spin/**/*.jpg", (r) =>
      r.fulfill({ body: "damaged" }),
    );
    await get("post-save").click();
    await get("post-status")
      .filter({ hasText: /couldn’t verify/i })
      .waitFor();
    assert.deepEqual(errors, []);
    await p.close();
    console.log(width, preset, "passed");
  }
} finally {
  await browser.close();
}
