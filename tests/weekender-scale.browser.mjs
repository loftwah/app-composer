import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  readFileSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { createServer } from "node:http";
import { once } from "node:events";
import { boardExamples, boardFragment } from "../src/lib/noticeboard.mjs";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";

const registry = resolve(process.argv[2]);
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const lab = read(registry);
assert.equal(lab.stage, "source-exported");
assert(Number.isInteger(lab.port) && lab.port > 0 && lab.port <= 65535);
assert.equal(lab.sourceOrigin, "http://localhost:" + lab.port);
const inventory = read(join(dirname(registry), "source-inventory.json"));
assert.equal(inventory.site.origin, lab.sourceOrigin);
assert.equal(inventory.site.title, "Macedon Weekender — fictional lab");
const path = "/weekender-market-checklist/";
const target =
  "https://maestro.loftwah.com/noticeboard" +
  boardFragment(boardExamples.market);
const original = "Market opens Saturday",
  changed = original + " at six";
const report = {
  node: process.version,
  wp: inventory.version,
  astro: read("node_modules/astro/package.json").version,
  started: new Date(),
  samples: [],
  browser: [],
};
const root = mkdtempSync(resolve("output/scale-"));
const file = join(root, "dist/index.html");
const get = (url) =>
  fetch(url, { redirect: "error", signal: AbortSignal.timeout(8000) });
const has = (body, title) =>
  body.includes(">" + title + "</h1>") &&
  body.includes('href="' + target + '"');
function build(body, title) {
  assert(has(body, title));
  const heading = body.match(
    /<h1 class="wp-block-post-title">([^<]+)<\/h1>/,
  )?.[1];
  const url = body.match(/href="([^"]+)">Open market checklist<\/a>/)?.[1];
  assert.equal(heading, title);
  assert.equal(url, target);
  const start = performance.now();
  mkdirSync(join(root, "src/pages"), { recursive: true });
  writeFileSync(
    join(root, "src/pages/index.astro"),
    `---
const { title, target } = ${JSON.stringify({ title: heading, target: url })};
---
<html lang="en"><head><title>{title}</title><meta name="viewport" content="width=device-width" /></head>
<body><main><h1>{title}</h1><a href={target}>Open market checklist</a></main></body></html>`,
  );
  execFileSync(
    process.execPath,
    [resolve("node_modules/astro/bin/astro.mjs"), "build"],
    {
      cwd: root,
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" },
      timeout: 60000,
    },
  );
  assert(has(readFileSync(file, "utf8"), title));
  return Math.round(performance.now() - start);
}
let cached;
const server = createServer(async (req, res) => {
  try {
    const [kind, ...parts] = req.url.slice(1).split("/");
    const url = "/" + parts.join("/");
    const publicGet =
      req.method === "GET" &&
      url === path &&
      !req.headers.cookie &&
      !req.headers.authorization;
    if (!["wp", "cached", "static"].includes(kind) || !publicGet) {
      res.writeHead(404, { "Cache-Control": "no-store" }).end();
      return;
    }
    let body, mode;
    if (kind === "static") {
      body = readFileSync(file, "utf8");
      mode = "FILE";
    } else if (kind === "cached" && cached && cached.until > Date.now()) {
      body = cached.body;
      mode = "HIT";
    } else {
      const response = await get(lab.sourceOrigin + path);
      assert.equal(response.status, 200);
      assert.equal(response.headers.has("set-cookie"), false);
      assert(
        !/private|no-store|no-cache/i.test(
          response.headers.get("cache-control") || "",
        ),
      );
      body = await response.text();
      if (kind === "cached") cached = { body, until: Date.now() + 60000 };
      mode = kind === "cached" ? "MISS" : "ORIGIN";
    }
    res
      .writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Trial": mode,
      })
      .end(body);
  } catch {
    res.writeHead(502).end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const kinds = ["wp", "cached", "static"];
const route = (kind) => origin + "/" + kind + path;
const ms = (value) => Number(value.toFixed(2));
async function sample(kind, phase, workers, loops, title = original) {
  const times = [],
    modes = {};
  let errors = 0;
  const start = performance.now();
  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (let i = 0; i < loops; i++) {
        const t = performance.now();
        try {
          const r = await get(route(kind));
          const headers = ms(performance.now() - t);
          const body = await r.text();
          assert.equal(r.status, 200);
          assert(has(body, title));
          const mode = r.headers.get("x-trial");
          modes[mode] = (modes[mode] || 0) + 1;
          times.push([headers, ms(performance.now() - t)]);
        } catch {
          errors++;
        }
      }
    }),
  );
  const duration = performance.now() - start;
  const percentiles = (index) => {
    const sorted = times.map((pair) => pair[index]).sort((a, b) => a - b);
    return [50, 95, 99].map(
      (p) => sorted[Math.ceil((times.length * p) / 100) - 1],
    );
  };
  report.samples.push({
    kind,
    phase,
    workers,
    errors,
    modes,
    rps: ms((times.length * 1000) / duration),
    headers: percentiles(0),
    body: percentiles(1),
    times,
  });
  assert.equal(errors, 0);
}
let browser;
try {
  report.buildMs = build(
    await (await get(lab.sourceOrigin + path)).text(),
    original,
  );
  for (const a of inventory.articles.filter((a) => a.status !== "publish")) {
    assert.equal(new URL(a.url).origin, lab.sourceOrigin);
    const r = await get(a.url);
    assert.equal(r.status, 404);
    await r.text();
  }
  for (const kind of kinds) {
    for (const [suffix, headers] of [
      ["?preview=true", {}],
      ["", { Cookie: "test=1" }],
      ["", { Authorization: "Bearer fictional" }],
    ]) {
      const r = await fetch(route(kind) + suffix, { headers });
      assert.equal(r.status, 404);
      assert.equal(r.headers.get("cache-control"), "no-store");
    }
    await sample(kind, "first", 1, 1);
  }
  for (let round = 0; round < 2; round++) {
    for (const [phase, workers, loops] of [
      ["ramp", 2, 16],
      ["burst", 8, 16],
      ["sustained", 4, 40],
    ]) {
      for (const kind of round ? [...kinds].reverse() : kinds)
        await sample(kind, phase, workers, loops);
    }
  }
  browser = await launchLayoutBrowser();
  report.chrome = browser.version();
  for (const kind of kinds) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await page.route("**/*", (r) =>
      [origin, lab.sourceOrigin].includes(new URL(r.request().url()).origin)
        ? r.continue()
        : r.abort(),
    );
    await page.addInitScript(() => {
      window.stats = { cls: 0 };
      for (const type of ["largest-contentful-paint", "layout-shift", "event"])
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (type === "largest-contentful-paint")
              window.stats.lcp = e.startTime;
            if (type === "layout-shift" && !e.hadRecentInput)
              window.stats.cls += e.value;
            if (type === "event" && e.interactionId)
              window.stats.event = Math.max(
                window.stats.event || 0,
                e.duration,
              );
          }
        }).observe({ type, buffered: true, durationThreshold: 16 });
    });
    await page.goto(route(kind));
    const link = page.getByRole("link", { name: "Open market checklist" });
    assert.equal(await link.getAttribute("href"), target);
    await link.evaluate((a) =>
      a.addEventListener("click", (e) => {
        e.preventDefault();
        a.textContent = "Selected";
      }),
    );
    await page.waitForTimeout(500);
    await link.click();
    await page.getByText("Selected", { exact: true }).waitFor();
    await page.waitForTimeout(250);
    report.browser.push({ kind, ...(await page.evaluate(() => window.stats)) });
    await page.close();
  }
  await sample("cached", "before edit", 1, 1);
  const start = performance.now();
  execFileSync(process.execPath, [
    "scripts/wordpress-lab.mjs",
    "retime",
    "--run",
    registry,
  ]);
  report.publishMs = Math.round(performance.now() - start);
  await sample("wp", "updated", 1, 1, changed);
  for (const kind of ["cached", "static"]) await sample(kind, "stale", 1, 1);
  cached = undefined;
  await sample("cached", "purged", 1, 1, changed);
  report.rebuildMs = build(
    await (await get(lab.sourceOrigin + path)).text(),
    changed,
  );
  await sample("static", "rebuilt", 1, 1, changed);
  console.log(JSON.stringify(report));
} finally {
  server.close();
  await browser?.close();
  rmSync(root, { recursive: true, force: true });
}
