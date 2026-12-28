import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { verifyExport } from "../scripts/check-migration-export.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2]).origin;
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1440],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 920 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(10000);
    page.on("dialog", (d) => d.accept());
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/")
        ? r.continue()
        : r.abort(),
    );
    await page.goto(origin + "/migration-map/", { timeout: 60000 });
    const id = (key) => page.locator("#" + key);
    await id("exercises").locator("summary").click();
    await id("staticExample").click();
    await id("tutorialReceipt").click();
    await id("findings").filter({ hasText: "2 consistent" }).waitFor();
    const download = async (key) => {
      const [d] = await Promise.all([
        page.waitForEvent("download"),
        id(key).click(),
      ]);
      return {
        name: d.suggestedFilename(),
        mimeType: "application/json",
        buffer: readFileSync(await d.path()),
      };
    };
    const plan = await download("plan"),
      report = await download("report"),
      rules = await download("staticDownload");
    const evidence = verifyExport(
      plan.buffer.toString(),
      report.buffer.toString(),
      rules.buffer.toString(),
    );
    assert.equal(evidence.suppliedChecks.failed, 0);
    await page.goto(origin + "/init#migration-handoff", {
      waitUntil: "networkidle",
      timeout: 60000,
    });
    await page.locator("[name=title]").fill("Fictional paper");
    await id("copy").waitFor({ state: "attached" });
    await page.waitForFunction(() => !document.querySelector("#copy").disabled);
    await page.context().setOffline(true);
    const requests = [];
    page.on("request", (r) => {
      // Scrolling the compact receipt into view can bring either stock preview
      // into the lazy-load margin. Permit only those exact local image GETs.
      if (
        r.resourceType() === "image" &&
        r.method() === "GET" &&
        ["ringmarket", "lighthouse"].some(
          (name) => r.url() === origin + "/brand/demo/" + name + "-v5.webp",
        )
      )
        return;
      requests.push(new URL(r.url()).pathname);
    });
    const original = await id("spec").textContent();
    const input = id("migration-file");
    await input.setInputFiles([report, plan]);
    await id("migration-apply").waitFor();
    const hash = createHash("sha256").update(plan.buffer).digest("hex");
    assert.match(
      await id("migration-counts").textContent(),
      /2 moves.+0 blocked/,
    );
    assert(await id("migration-preview").isHidden());
    await id("migration-details").locator("summary").click();
    assert((await id("migration-preview").textContent()).includes(hash));
    const brief = async () => id("prompt").textContent();
    assert(!(await brief()).includes(hash));
    await id("migration-apply").click();
    assert((await brief()).includes(hash));
    assert.match(
      await brief(),
      /keeps redirects running after WordPress stops/,
    );
    assert.doesNotMatch(await brief(), /weekender-demo|Readers saved/);
    assert.equal(await id("spec").textContent(), original);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await page.locator("[name=title]").fill("Another paper");
    assert(!(await brief()).includes(hash));
    await input.setInputFiles([
      report,
      { ...plan, buffer: Buffer.concat([plan.buffer, Buffer.from(" ")]) },
    ]);
    await id("migration-status")
      .filter({ hasText: "Nothing is attached" })
      .waitFor();
    await page.evaluate(() => {
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = async function () {
        await new Promise((done) => (window.releaseFile = done));
        return read.call(this);
      };
    });
    await input.setInputFiles(plan);
    await page.waitForFunction(() => !!window.releaseFile);
    await page.locator("[name=title]").fill("Third paper");
    await page.evaluate(() => window.releaseFile());
    await id("migration-status").filter({ hasText: "draft changed" }).waitFor();
    assert(await id("migration-apply").isHidden());
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      width,
      "real editor files, matching pair, digest-only brief, changed draft, mismatched report and stale read",
    );
  } finally {
    await browser.close();
  }
}
