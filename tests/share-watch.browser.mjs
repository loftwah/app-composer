import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { build } = createRequire(import.meta.resolve("astro"))("esbuild");
const { chromium, webkit } = await loadPlaywright();
const component = readFileSync(
  "src/components/ProjectComparison.astro",
  "utf8",
);
const contents = component.split("<script>")[1].split("</script>")[0];
const code = (
  await build({
    stdin: {
      contents,
      resolveDir: process.cwd() + "/src/components",
      loader: "ts",
    },
    bundle: true,
    write: false,
  })
).outputFiles[0].text;
const css = component
  .split("<style>")[1]
  .split("</style>")[0]
  .replaceAll(/:global\((\w+)\)/g, "$1");
const revision = "a".repeat(40),
  project = "composer-media-studio",
  checkedAt = "2026-12-26T04:05:06.000Z";
const path = "/media-studio/watch/studio-social-kit.vtt",
  sha = "d".repeat(64);
const report = {
  project,
  format: "share-watch/1",
  checkedAt,
  revision,
  observations: [
    {
      path,
      status: "read",
      current: { revision, checkedAt, bytes: 42, sha },
      previous: { revision, checkedAt, bytes: 10, sha: "b".repeat(64) },
    },
  ],
  findings: [{ credit: "injected" }],
};
const row = {
  project,
  path,
  sha: "",
  state: "remote",
  uses: [
    {
      hidden: false,
      title: "Fictional captions",
      credit: "Original author",
      role: "Captions",
    },
  ],
};
// Fictional fields from Studio's ProjectStorageReport. Only counts may leave
// the comparison function, even for a match in the current release.
const storage = {
  format: "media-studio.storage-report/v1",
  readOnly: true,
  writes: 0,
  generatedAt: Date.parse(checkedAt),
  project: {
    id: "privatefixture_book",
    name: "privatefixture title",
    slug: "privatefixture-slug",
  },
  coverage: {
    complete: true,
    assetsScanned: 2,
    liveAssets: 2,
    tombstonedAssets: 0,
    objectChecks: true,
    objectChecksTruncated: false,
    usesTruncated: false,
    duplicateGroupsTruncated: false,
    sources: [],
    note: "privatefixture note",
  },
  assets: ["present", "missing"].map((state, index) => ({
    id: "privatefixture_asset_" + index,
    kind: "image",
    title: "privatefixture photo",
    bytes: 42,
    mime: "image/png",
    sha256: index ? "e".repeat(64) : sha,
    source: "upload",
    role: "original",
    referenceState: "unused",
    protected: false,
    published: false,
    uses: 0,
    storage: state,
    legacyReasons: [],
    href: "https://privatefixture.invalid/photo",
    file: "/api/assets/privatefixture_asset_" + index + "/file",
  })),
  missingReferencedObjects: [
    {
      assetId: "privatefixture_asset_1",
      key: "privatefixture/key",
      reason: "object_missing",
      bytes: 42,
    },
  ],
};
const privateValue = /privatefixture|d{12}|e{12}/i;
const origin = "https://fiction.invalid/share/library/coverage";
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 320],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(3000);
    let withdrawn = false,
      expired = false;
    const errors = [];
    let releaseReads = 0,
      opening = true;
    page.on("pageerror", (e) => errors.push(e.message));
    await page.routeWebSocket("**/*", () => errors.push("Unexpected socket"));
    await page.route("**/*", (route) => {
      const req = route.request();
      if (
        privateValue.test(
          JSON.stringify([req.url(), req.headers(), req.postData()]),
        )
      )
        errors.push("Private value in request");
      if (opening && req.url() === origin && req.method() === "GET") {
        opening = false;
        return route.fulfill({
          contentType: "text/html",
          body:
            "<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}" +
            css +
            '</style><input hidden id="release-file" data-revision="' +
            revision +
            '">' +
            component.split("<script>")[0] +
            "<script>" +
            code +
            "</script>",
        });
      }
      if (req.url() === origin + "?download=1" && req.method() === "GET") {
        releaseReads++;
        return route.fulfill({
          status: expired ? 404 : 200,
          json: {
            revision,
            rows: [
              withdrawn ? { ...row, state: "withdrawn" } : row,
              {
                ...row,
                state: withdrawn ? "withdrawn" : "listed",
                path: "/poster.png",
                sha,
                uses: [{ ...row.uses[0], description: "Poster" }],
              },
            ],
          },
        });
      }
      errors.push("Unexpected request");
      return route.abort();
    });
    await page.goto(origin);
    await page.getByText("Compare a project report").click();
    const upload = (data) =>
      page.locator("#project-report").setInputFiles({
        name: "watch.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
    await upload(report);
    const list = page.locator("#comparison-files");
    await list.getByText(/Changed since last check/).waitFor();
    await page.locator("#comparison-filter").selectOption("replaced");
    await page.locator("#comparison-search").fill("bbbbbbbb");
    await list.locator("summary").click();
    await list.getByText(/Original author/).waitFor();
    assert(!(await list.textContent()).includes("injected"));
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.argv[2])
      await page.screenshot({
        path: process.argv[2] + "/storage-" + width + ".png",
        fullPage: true,
      });
    await upload({ ...report, observations: [] });
    await page.getByText(/earlier comparison is still open/).waitFor();
    const before = releaseReads;
    await upload(storage);
    const status = page.locator("#comparison-status");
    const count = page.locator("#comparison-count");
    await status.filter({ hasText: /storage health/i }).waitFor();
    assert.match(await status.innerText(), /candidate/i);
    assert.deepEqual((await count.innerText()).match(/\d+/g), [
      "1",
      "0",
      "1",
      "0",
    ]);
    assert.equal(releaseReads, before + 1);
    assert.equal(await list.textContent(), "");
    for (const id of ["project", "filter", "search", "more"])
      assert(await page.locator("#comparison-" + id).isHidden());
    const leaked = await page.evaluate(
      (forbidden) =>
        forbidden.test(
          JSON.stringify([
            document.documentElement.outerHTML,
            localStorage,
            sessionStorage,
            Array.from(
              document.querySelectorAll("input,select"),
              (el) => el.value,
            ),
          ]),
        ),
      privateValue,
    );
    assert.equal(leaked, false, "Storage report identifiers must stay private");
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.argv[2])
      await page.screenshot({
        path: process.argv[2] + "/storage-health-" + width + ".png",
        fullPage: true,
      });
    await page.getByText("Close report").click();
    assert.equal(await status.textContent(), "");
    assert.equal(await count.textContent(), "");
    assert(await page.locator("#comparison-results").isHidden());
    assert(
      await page
        .locator("#project-report")
        .evaluate((el) => el === document.activeElement && !el.files.length),
    );
    withdrawn = true;
    await upload(storage);
    await status.filter({ hasText: /storage health/i }).waitFor();
    assert.deepEqual((await count.innerText()).match(/\d+/g), [
      "0",
      "1",
      "1",
      "0",
    ]);
    assert.equal(await list.textContent(), "");
    assert.equal(releaseReads, before + 2);
    await upload(report);
    await list.getByText(/Hidden from gallery/).waitFor();
    assert(!(await list.textContent()).includes("Original author"));
    assert(await page.locator("#comparison-filter").isVisible());
    await page.getByText("Close report").click();
    assert.equal(await list.textContent(), "");
    expired = true;
    await upload(report);
    await page.getByText(/Check your sign-in/).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      width,
      "comparison, search, private Storage health counts, withdrawal, malformed import, reset, expired access passed",
    );
  } finally {
    await browser.close();
  }
}
