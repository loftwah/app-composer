// MIT. Read the original files and visible credits without the WordPress source.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { createHash } from "node:crypto";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";
import { guidePath } from "../scripts/lib/weekender-media.mjs";
const [, , registry, origin] = process.argv;
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const run = read(registry);
const inventory = read(dirname(registry) + "/source-inventory.json");
assert(run.stage === "source-off" && !run.cloudflared && inventory.fictional);
assert(
  /^http:\/\/localhost:[1-9]\d{3,4}$/.test(origin) &&
    origin === new URL(origin).origin,
);
assert.equal(run.sourceOrigin, "http://localhost:" + run.port);
assert.equal(inventory.site.origin, run.sourceOrigin);
assert.notEqual(origin, run.sourceOrigin);
await assert.rejects(
  fetch(run.sourceOrigin, {
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  }),
  (err) => err.cause?.code === "ECONNREFUSED",
);
const published = inventory.articles.filter((r) => r.status === "publish");
assert.equal(published.length, 4);
const guide = inventory.media.find((m) => m.mime === "text/plain");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const browser = await launchLayoutBrowser();
try {
  const width = process.env.WEBKIT_PATH ? 390 : 1360;
  for (const row of published) {
    const url = new URL(row.url);
    assert(
      url.origin === run.sourceOrigin &&
        /^\/\d{4}\/\d{2}\/[a-z0-9-]+\/$/.test(url.pathname),
    );
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      serviceWorkers: "block",
    });
    let outside = 0;
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (
        req.method() !== "GET" ||
        new URL(req.url()).origin !== origin ||
        req.redirectedFrom()
      ) {
        outside++;
        return route.abort();
      }
      const response = await route.fetch({ maxRedirects: 0 });
      if (response.status() >= 300 && response.status() < 400) {
        outside++;
        return route.abort();
      }
      return route.fulfill({ response });
    });
    const response = await page.goto(origin + url.pathname);
    assert.equal(response.status(), 200);
    const image = page.locator("figure img"),
      meta = inventory.media.find((m) => m.id === row.featuredImage);
    assert.equal(await image.getAttribute("alt"), meta.alt);
    assert.equal(await page.locator("figcaption").innerText(), meta.caption);
    assert.equal(await page.locator("h1").innerText(), row.title);
    assert.equal(
      await page.locator(".publisher-byline").innerText(),
      "By " + row.authorName,
    );
    assert(
      await image.evaluate(async (e) => {
        await e.decode();
        return e.naturalWidth > 0;
      }),
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const displayed = new URL(await image.getAttribute("src"), origin);
    const original = new URL(
      displayed.searchParams.get("href") ?? displayed.href,
      origin,
    );
    assert.equal(original.origin, origin);
    assert(
      /^\/_emdash\/api\/media\/file\/[A-Za-z0-9_-]+\.webp$/.test(
        original.pathname,
      ) && !original.search,
    );
    const file = await fetch(original, {
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    assert(file.ok);
    assert.equal(digest(Buffer.from(await file.arrayBuffer())), meta.sha256);
    const link = page.getByText("fictional weekend guide");
    assert.equal(await link.getAttribute("href"), guidePath);
    const [download] = await Promise.all([
      page.waitForResponse((r) => r.url() === origin + guidePath, {
        timeout: 8000,
      }),
      link.click(),
    ]);
    assert.equal(download.status(), 200);
    assert.match(
      download.headers()["content-type"],
      /^text\/plain;\s*charset=utf-8$/i,
    );
    assert.equal(digest(await download.body()), guide.sha256);
    assert.equal(outside, 0);
    console.log(
      "Article",
      row.id,
      "matched at",
      width,
      "in",
      browser.version(),
    );
    await page.close();
  }
} finally {
  await browser.close();
}
