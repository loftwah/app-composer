// Public visitor. Run with node tests/liferaft-recovery.browser.mjs.
// Set WEBKIT_PATH to the installed WebKit launcher for the phone layout.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";

// Pinned to the fictional archive in Liferaft's published recovery guide.
// A real mailbox must never enter this check.
const expected =
  "4b8fe6f7d84f3dada20046999071123da3164137323b6e6e0160b4523501069d";
const browser = await launchLayoutBrowser();
try {
  const width = process.env.WEBKIT_PATH ? 390 : 1360;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(12000);
  await page.goto("https://maestro.loftwah.com/demo/examples", {
    waitUntil: "domcontentloaded",
  });
  const search = page.getByRole("searchbox", {
    name: "Search finished projects",
  });
  await search.fill("Liferaft");
  await search.press("Enter");
  await page.waitForURL((url) => url.searchParams.get("q") === "Liferaft");
  const link = page.getByRole("link", {
    name: /^Liferaft attachment recovery/,
  });
  assert.equal(
    await link.getAttribute("href"),
    "https://liferaft.loftwah.com/#recover-a-copy",
  );
  await link.press("Enter");
  await page.waitForURL("https://liferaft.loftwah.com/#recover-a-copy");
  await page
    .getByText("Which email has the PDF?", { exact: true })
    .press("Enter");
  const download = page.getByRole("link", {
    name: /Download Alice.s two fictional emails/,
  });
  assert.equal(
    await download.getAttribute("href"),
    "/media/invoice/Alice.mbox",
  );
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    download.press("Enter"),
  ]);
  assert.equal(file.suggestedFilename(), "Alice.mbox");
  const bytes = await readFile(await file.path());
  assert.equal(bytes.length, 1648);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), expected);
  console.log(browser.version(), width, "Alice.mbox", bytes.length, expected);
} finally {
  await browser.close();
}
