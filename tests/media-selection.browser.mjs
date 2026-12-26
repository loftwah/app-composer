import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
const { chromium, webkit } = await loadPlaywright(),
  origin = process.argv[2] || "http://127.0.0.1:4397";
let raw;
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      hasTouch: width < 500,
      colorScheme: width === 390 ? "dark" : "light",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => console.error(e.message));
    const bad = [];
    await page.route("**/*", async (r) => {
      const q = r.request();
      const url = new URL(q.url());
      if (
        [q.url(), q.postData() || ""].some((value) =>
          value.includes("nightshift"),
        )
      ) {
        bad.push("tag left the page");
        return r.abort();
      }
      if (
        q.method() !== "GET" &&
        url.origin === new URL(page.url()).origin &&
        (url.pathname === "/cdn-cgi/rum" ||
          url.pathname.startsWith("/cdn-cgi/challenge-platform/"))
      )
        return r.abort();
      if (q.method() !== "GET") {
        bad.push(q.method());
        return r.abort();
      }
      return r.continue();
    });
    const panel = page.locator("[data-selection]"),
      summary = panel.locator("summary"),
      status = panel.locator("[data-list-status]");
    const open = async (spec) => {
      await page.goto(origin + "/share/library?" + spec, {
        waitUntil: "domcontentloaded",
      });
      await summary.waitFor();
    };
    async function save() {
      const pending = page.waitForEvent("download");
      await panel.getByText("Download list").click();
      return readFileSync(await (await pending).path(), "utf8");
    }
    const load = (s) =>
      panel.locator("input[type=file]").setInputFiles({
        name: "keep.json",
        mimeType: "application/json",
        buffer: Buffer.from(s),
      });
    if (!raw) {
      for (const q of [
        "project=spin&kind=video",
        "project=loftwah-pro-bodyboarding&kind=image",
        "kind=audio",
      ]) {
        await open(q);
        await page.locator("[data-pick]").first().press("Enter");
        console.log(q, await summary.textContent());
      }
      await summary.click();
      await panel.locator("li a").nth(2).waitFor();
      raw = await save();
      if (process.env.SHOTS)
        writeFileSync(process.env.SHOTS + "/three.json", raw);
      assert.equal(JSON.parse(raw).items.length, 3);
      assert(!raw.includes("https:"));
    } else {
      await open("kind=audio&view=list");
      await summary.click();
      await load(raw);
      await panel.locator("li a").nth(2).waitFor();
    }
    const tags = panel.getByLabel("Tag for all items");
    await tags.fill("nightshift");
    await panel.getByText("Preview tag").click();
    await panel.getByText(/3 of 3/).waitFor();
    assert.equal(await save(), raw);
    await panel.getByText("Apply tag").click();
    assert.equal(
      JSON.parse(await save()).items.filter((i) => i.tags[0] === "nightshift")
        .length,
      3,
    );
    await panel.getByText("Undo").click();
    assert.equal(await save(), raw);
    await load("{broken");
    await status.getByText(/Could not open/).waitFor();
    assert.equal(await save(), raw);
    await load(
      JSON.stringify({
        format: "maestro.media-selection/1",
        items: [{ id: "a".repeat(64), tags: [], href: "https://example.org/" }],
      }),
    );
    await panel.getByText(/Unavailable or changed/).waitFor();
    assert.equal(await panel.locator("li a").count(), 3);
    assert(!(await save()).includes("example.org"));
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.env.SHOTS)
      await panel.screenshot({
        path: process.env.SHOTS + "/" + width + ".png",
      });
    assert.deepEqual(bad, []);
    console.log(
      width,
      "cross-browser list, tag preview, undo, damaged and unavailable passed",
    );
  } finally {
    await browser.close();
  }
}
