import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { unzip } from "../lib/launch-kit/archive.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4417";
for (const [engine, width, count] of [
  [chromium, 320, 4],
  [webkit, 390, 2],
  [chromium, 1440, 1],
  [webkit, 768, 3],
]) {
  const b = await engine.launch(
    engine === chromium
      ? { channel: "chrome" }
      : { executablePath: process.env.WEBKIT_PATH },
  );
  try {
    const page = await b.newPage({
      viewport: { width, height: 820 },
      hasTouch: width < 500,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400 && r.url().includes("share-artwork-download"))
        console.log(r.status(), r.url().split("?")[0]);
    });
    page.setDefaultTimeout(15000);
    await page.goto(base + "/share", { waitUntil: "domcontentloaded" });
    const items = page.locator("[data-pin]");
    for (let i = 0; i < count; i++) await items.nth(i).click();
    await page.click(".open-board");
    const ids = await page
      .locator(".board-grid a")
      .evaluateAll((as) => as.map((a) => a.pathname.split("/").pop()));
    await page.click(".save-board summary");
    await page.fill(".save-board textarea", "Do not include this note");
    await page.fill(".save-board input", "My private list");
    const trigger = page.locator("[data-sheet]");
    const status = page.locator(".sheet-export [role=status]");
    if (count === 4) {
      await page.route("**/share/shortlist.json?*", (r) =>
        r.fulfill({ status: 503 }),
      );
      await trigger.click();
      await status.getByText(/Retry/).waitFor();
      await page.unroute("**/share/shortlist.json?*");
      await trigger.click();
      await trigger.click();
      assert.equal(await trigger.textContent(), "Download contact sheet");
    }
    const pending = page.waitForEvent("download", { timeout: 65000 });
    await trigger.click();
    const download = await Promise.race([
      pending,
      status
        .getByText(/Retry/)
        .waitFor({ timeout: 66000 })
        .then(() => {
          throw Error("Failed to export");
        }),
    ]);
    const files = unzip(new Uint8Array(await readFile(await download.path())));
    assert.equal(files.size, 3);
    const jpg = files.get("contact-sheet.jpg");
    const manifest = JSON.parse(
      new TextDecoder().decode(files.get("provenance.json")),
    );
    assert.deepEqual(
      manifest.artwork.map((a) => a.id),
      ids,
    );
    assert.equal(
      manifest.sheetSha256,
      createHash("sha256").update(jpg).digest("hex"),
    );
    const credits = new TextDecoder().decode(files.get("credits.txt"));
    for (const art of manifest.artwork) {
      assert(
        credits.includes(art.alt) &&
          credits.includes(art.credit) &&
          credits.includes(art.canonical),
      );
      assert.match(art.revision, /^[a-f0-9]{64}$/);
    }
    assert.doesNotMatch(
      credits + JSON.stringify(manifest),
      /Do not include this note|My private list/,
    );
    const size = await page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(
        new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], {
          type: "image/jpeg",
        }),
      );
      return [bitmap.width, bitmap.height];
    }, Buffer.from(jpg).toString("base64"));
    assert.deepEqual(size, [1600, count > 2 ? 1920 : 1100]);
    if (process.env.CAPTURE)
      await writeFile(process.env.CAPTURE + width + ".jpg", jpg);
    assert.deepEqual(errors, []);
    console.log(
      width,
      count,
      size,
      files.size,
      "files, credits, canonical URLs, checksum and note exclusion passed",
    );
  } finally {
    await b.close();
  }
}
