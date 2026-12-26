import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { validateSpec } from "../src/lib/spec.mjs";

const { chromium, webkit } = await loadPlaywright();
const url = new URL("/init", process.argv[2]).href;
const output = process.env.INIT_EVIDENCE;
const key = "composer:init:v1";
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(9000);
    await page.route("**/*", (r) =>
      ["GET", "HEAD"].includes(r.request().method()) ? r.continue() : r.abort(),
    );
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const open = () => page.waitForSelector("#init-form:not([inert])");
    await open();
    const title = page.locator("[name=title]");
    await title.fill("Harbour night");
    await page.locator("#add-card").click();
    await page.locator("[name=card-title]").fill("Map");
    await page.locator("[name=card-url]").fill("https://map.example.test/");
    await page.locator("[name=card-url]").blur();
    await page
      .locator("summary")
      .filter({ hasText: "Settings for each app" })
      .click();
    await page.locator('[data-separate-settings="guestbook"]').check();
    await page.locator("[name=guestbook-title]").fill("Shoreline photos");
    const get = async () => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        page.locator("#download").click(),
      ]);
      return JSON.parse(await readFile(await file.path()));
    };
    const current = await get();
    const old = structuredClone(current);
    old.sources[0].commit = "40b4b3b92cbad04b781983091544005a742de3a4";
    old.sources[1].commit = "e3169dc0bea5076560cc8916efdd28fd744323c8";
    assert.throws(() => validateSpec(old));
    const store = (data) =>
      page.evaluate(
        ([k, v]) => localStorage.setItem(k, JSON.stringify(v)),
        [key, data],
      );
    const stored = () =>
      page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    const review = page.locator("#recover-pair");
    const changes = page.locator("#pair-changes");
    const accept = page.locator("#replace-import");
    await store(old);
    await page.reload();
    await open();
    await review.click();
    assert.equal(await changes.locator("a").count(), 2);
    assert.equal(
      await changes.locator("a").last().getAttribute("href"),
      current.sources[1].repository +
        "/compare/" +
        old.sources[1].commit +
        "..." +
        current.sources[1].commit,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (output)
      await changes.screenshot({ path: output + "/review-" + width + ".png" });
    await page.locator("#cancel-import").click();
    assert.deepEqual(await stored(), old);
    await review.click();
    await store(current);
    await accept.click();
    assert.ok(await page.locator("#draft-conflict").isVisible());
    assert.deepEqual(await stored(), current);
    await store(old);
    await page.reload();
    await open();
    await review.click();
    await accept.click();
    assert.deepEqual(await stored(), old);
    assert.deepEqual(await get(), current);
    async function checkHandoff(phase) {
      const text = await page.locator("#prompt").textContent();
      const body = JSON.parse(
        text.split("Specification (version 2):\n")[1].split("\n\n")[0],
      );
      assert.deepEqual(body, await get());
      if (output)
        await writeFile(output + "/" + phase + "-" + width + ".txt", text);
    }
    await checkHandoff("recovered");
    await title.fill("Harbour night two");
    await checkHandoff("remix");
    await page.locator("#save-draft").click();
    await page.waitForFunction(
      (k) =>
        JSON.parse(localStorage.getItem(k)).config.title ===
        "Harbour night two",
      key,
    );
    await page.reload();
    await open();
    assert.equal(await title.inputValue(), "Harbour night two");
    const load = (data) =>
      page
        .locator("#import")
        .setInputFiles({
          name: "event.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(data)),
        });
    await load(old);
    await changes.waitFor();
    await title.fill("Keep me");
    assert.ok(await changes.isHidden());
    const foreign = structuredClone(old);
    foreign.sources[0].repository = "https://example.test/bad";
    await load(foreign);
    await page
      .getByText(/selected app contracts/)
      .first()
      .waitFor();
    assert.ok(await changes.isHidden());
    assert.equal(await title.inputValue(), "Keep me");
    await load(old);
    await changes.waitFor();
    await accept.click();
    assert.deepEqual(await get(), current);
    assert.equal((await stored()).config.title, "Harbour night two");
    console.log(
      width,
      "saved and imported pair recovered, declined and stale reviews protected, foreign repository refused",
    );
  } finally {
    await browser.close();
  }
}
