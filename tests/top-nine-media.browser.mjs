import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const origin = process.argv[2] || "http://127.0.0.1:4597";
for (const [engine, width] of [
  [chromium, 1366],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width, height: 880 },
      hasTouch: width < 500,
      isMobile: width < 500,
      reducedMotion: "reduce",
      colorScheme: width === 390 ? "dark" : "light",
    });
    p.setDefaultTimeout(12000);
    const external = [],
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (
        /(apple\.com|wikidata\.org|spotify\.com|wikimedia\.org)$/.test(
          new URL(r.url()).hostname,
        )
      )
        external.push(r.url());
    });
    await p.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text) => {
            window.copied = text;
          },
        },
      }),
    );
    const paste = async (text) => {
      await p.goto(origin + "/top-nine");
      await p.waitForSelector("[data-nine-preview]");
      const start = Date.now();
      await p.click("[data-nine-paste-shortcut]");
      await p.fill("[data-list-text]", text);
      await p.click("[data-list-fill]");
      const titles = await p
        .locator("[data-object]")
        .evaluateAll((inputs) => inputs.map((i) => i.value));
      assert.deepEqual(
        titles,
        text.split("\n").map((line) => line.split("\t")[0]),
      );
      return Date.now() - start;
    };
    const exportImage = async (name) => {
      const [download] = await Promise.all([
        p.waitForEvent("download"),
        p.click("[data-download]"),
      ]);
      const png = await readFile(await download.path());
      assert.equal(png.readUInt32BE(16), 1080);
      assert.equal(png.readUInt32BE(20), 1350);
      if (process.argv[3])
        await writeFile(
          process.argv[3] + "/" + width + "-" + name + ".png",
          png,
        );
      return png;
    };
    for (const kind of [
      "pc-games",
      "console-games",
      "films-and-series",
      "albums",
      "technical-books",
      "apps",
      "languages",
      "foods",
      "mixed",
    ]) {
      const text = (
        await readFile("tests/fixtures/top-nine-" + kind + ".tsv", "utf8")
      ).trim();
      console.log(
        width,
        kind,
        await paste(text),
        "ms",
        (await exportImage(kind)).length,
        "bytes",
      );
    }
    let requests = 0;
    await p.route("**/top-nine/covers/**", async (route) => {
      if (++requests !== 1) return route.continue();
      const response = await route.fetch();
      const body = await response.body();
      body[body.length - 1] ^= 1;
      await route.fulfill({ response, body });
    });
    await paste(
      [
        "Anarch\t\thttps://www.wikidata.org/wiki/Q114540914",
        "Open Goldberg Variations\t\thttps://music.apple.com/us/album/bach-goldberg-variations/1162185845",
        "Dune\t\thttps://www.wikidata.org/wiki/Q114819",
        "四",
        "Five",
        "Six",
        "Seven",
        "Eight",
        "Nine",
      ].join("\n"),
    );
    assert.equal(requests, 0);
    const textOnly = await exportImage("text");
    if (!(await p.isVisible('[data-reviewed-art="0"]')))
      await p.click("[data-music-panel] summary");
    const buttons = p.locator("[data-reviewed-art]");
    assert.equal(await buttons.count(), 2);
    await buttons.first().press("Enter");
    await p.waitForFunction(() =>
      document
        .querySelector("[data-cover-status]")
        .textContent.includes("couldn’t"),
    );
    assert.equal(await p.locator("[data-covered]").count(), 0);
    assert.deepEqual(await exportImage("rejected"), textOnly);
    for (const i of [0, 1]) {
      await buttons.nth(i).click();
      await p.waitForFunction(
        (n) => document.querySelectorAll("[data-cover-linked] li").length === n,
        i + 1,
      );
    }
    assert.equal(
      await p.locator("[data-nine-preview] [data-covered]").count(),
      2,
    );
    const approved = await exportImage("approved");
    assert(!approved.equals(textOnly));
    await p.click("[data-copy]");
    const url = await p.evaluate(() => window.copied);
    // Maestro can hand this route to Composer's canonical editor.
    const editor = new URL(p.url());
    if (editor.origin !== origin) {
      assert.equal(origin, "https://maestro.loftwah.com");
      assert.equal(editor.origin, "https://composer.loftwah.com");
    }
    assert.equal(editor.pathname, "/top-nine");
    assert.equal(new URL(url).origin, editor.origin);
    assert.equal(new URL(url).pathname, editor.pathname);
    assert.match(new URL(url).hash, /^#result=/);
    const recipient = await browser.newPage();
    await recipient.goto(url);
    await recipient.waitForFunction(
      () =>
        document.querySelectorAll("[data-nine-preview] [data-covered]")
          .length === 2,
      null,
      { timeout: 12000 },
    );
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    console.log(
      width,
      "changed bytes rejected, retry successful, two covers reopened",
    );
  } finally {
    await browser.close();
  }
}
