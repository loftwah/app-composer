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
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => {
      const req = route.request();
      if (req.url() === origin)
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
      if (req.url() === origin + "?download=1" && req.method() === "GET")
        return route.fulfill({
          status: expired ? 404 : 200,
          json: {
            revision,
            rows: [withdrawn ? { ...row, state: "withdrawn" } : row],
          },
        });
      errors.push(req.url());
      return route.abort();
    });
    await page.goto(origin);
    await page.getByText("Compare a project report").click();
    const upload = (data) =>
      page
        .locator("#project-report")
        .setInputFiles({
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
    withdrawn = true;
    await upload(report);
    await list.getByText(/Hidden from gallery/).waitFor();
    assert(!(await list.textContent()).includes("Original author"));
    await page.getByText("Close report").click();
    assert.equal(await list.textContent(), "");
    expired = true;
    await upload(report);
    await page.getByText(/Check your sign-in/).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      width,
      "comparison, search, withdrawal, malformed import, reset, expired access passed",
    );
  } finally {
    await browser.close();
  }
}
