// Run with Node, sqlite3 and Playwright. All writes are synthetic, in memory.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const base = process.argv[2] || "http://localhost:4481";
const share = "/share/storage-pages-and-runs";
const guide = "/articles/why-databases-rewrite-data";
const sql = readFileSync(
  new URL("../public/articles/receipt-replay.sql", import.meta.url),
  "utf8",
);
const replay = (input) =>
  execFileSync("sqlite3", [":memory:"], { input, encoding: "utf8" }).trim();
const rows = replay(sql);
assert.equal(
  rows,
  "1|north|job-42|saved|A\n2|north|job-42|retry|A\n3|north|job-42|conflict|A\n4|south|job-42|saved|C",
);
const matching = sql.replace("'B'", "'A'");
assert.match(replay(matching), /3\|north\|job-42\|retry\|A/);
assert.equal(
  replay(
    matching.replace(
      "(3, 'north', 'job-42', 'done', 'north/result",
      "(3, 'north', 'job-42', 'done', 'north/change",
    ),
  ),
  rows,
);
for (const [engine, width, height] of [
  [chromium, 1440, 960],
  [webkit, 390, 844],
  [chromium, 320, 568],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: width < 600,
      hasTouch: width < 600,
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            if (window.copiedText) throw new Error("denied");
            window.copiedText = value;
          },
        },
      });
    });
    const inspect = async (name) => {
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name,
      );
      if (process.env.CAPTURES)
        await page.screenshot({
          path:
            process.env.CAPTURES + "/storage-" + width + "-" + name + ".jpg",
          fullPage: true,
        });
    };
    const click = (locator) =>
      width < 600 ? locator.tap() : locator.press("Enter");
    const save = async (locator) => {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        locator.click(),
      ]);
      return readFileSync(await file.path());
    };
    await page.goto(base + "/architecture#storage");
    await click(page.locator('#storage a[href="' + share + '"]'));
    const feature = page.locator(".storage-print");
    await feature.waitFor();
    const image = feature.locator("img");
    await page.waitForFunction(
      () => document.querySelector(".storage-print img")?.naturalWidth === 1200,
    );
    assert.equal(
      await image.getAttribute("alt"),
      await feature.locator("[data-copy] p").last().textContent(),
    );
    await inspect("diagram");
    await click(page.getByRole("button", { name: "Copy caption" }));
    assert.equal(
      await page.evaluate(() => window.copiedText),
      await feature.locator("[data-copy] p").first().textContent(),
    );
    await click(page.getByRole("button", { name: "Copy alt text" }));
    await feature.getByText(/Copy command/).waitFor();
    assert.equal(
      await page.evaluate(() => getSelection().toString()),
      await image.getAttribute("alt"),
    );
    assert.deepEqual(
      await save(feature.getByText("Download PNG")),
      readFileSync(
        new URL(
          "../public" + (await image.getAttribute("src")),
          import.meta.url,
        ),
      ),
    );
    await click(feature.getByText("Try the example"));
    await page.waitForURL(
      "**" + guide + "#what-if-the-same-id-turns-up-with-a-different-file",
    );
    const example = page.locator('a[download="receipt-replay.sql"]');
    await example.waitFor();
    assert.equal((await save(example)).toString(), sql);
    assert.equal(
      (await page.locator("article pre").last().innerText()).trim(),
      rows,
    );
    assert.equal(await page.locator("article table").count(), 2);
    await inspect("guide");
    await click(page.locator('article a[href="' + share + '"]'));
    await feature.waitFor();
    await page.goto(base + "/share");
    await click(page.locator(".gallery-more summary"));
    await page.locator('.gallery-more a[href="' + share + '"]').waitFor();
    assert.deepEqual(errors, []);
    console.log(
      width,
      "architecture, Share, diagram, copy, denied fallback, verified SQL replay",
    );
  } finally {
    await browser.close();
  }
}
