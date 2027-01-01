// MIT. Read-only paired local rehearsal. Never follow redirects or execute imported HTML.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";
import { timings } from "../src/lib/migration-pair.mjs";

const registry = resolve(process.argv[2]),
  candidate = process.argv[3];
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const hash = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
const run = read(registry),
  source = run.sourceOrigin;
function local(origin) {
  const u = new URL(origin);
  return (
    u.hostname === "localhost" &&
    Number(u.port) > 1023 &&
    origin === "http://localhost:" + u.port
  );
}
assert(
  local(candidate) && local(source) && source !== candidate && !run.cloudflared,
  "Use two different local Weekender ports.",
);
assert.equal(source, "http://localhost:" + run.port);
assert(["source-exported", "source-off"].includes(run.stage));
assert.equal(run.destination, join(run.root, "destination"));
const manifest = read(join(run.destination, "weekender-lab.json"));
assert.equal(manifest.sourceBase, run.sourceBase);
const routes = read(join(run.destination, "src/old-routes.json"));
assert.equal(
  manifest.oldRoutesSHA256,
  createHash("sha256").update(JSON.stringify(routes)).digest("hex"),
);
const file = (name) => join(dirname(registry), name);
const snap = read(file("source-snapshot.json")),
  inventory = read(file("source-inventory.json"));
assert(snap.fictional && snap.nativeWordPressExport && inventory.fictional);
assert.equal(inventory.site.origin, source);
assert.equal(snap.wxrSHA256, hash(file("source-wordpress-export.xml")));
const entries = [...inventory.articles, ...inventory.pages];
assert.equal(entries.length, 11);
assert.equal(new Set(entries.map((row) => row.url)).size, 11);
const hidden = entries.filter((row) => row.status !== "publish");
assert.equal(hidden.length, 4);
for (const row of entries) {
  const url = new URL(row.url);
  assert(
    routes.some(
      (r) =>
        r.wordpressId === row.id &&
        r.slug === row.slug &&
        r.path === url.pathname &&
        r.query === url.search,
    ),
  );
  assert(url.origin === source && !url.username && !url.password && !url.hash);
  assert(
    (/^\/(?:[a-z0-9-]+\/){1,3}$/.test(url.pathname) && !url.search) ||
      (url.pathname === "/" && url.search === "?p=" + row.id),
  );
}
if (run.stage === "source-off") {
  await assert.rejects(
    fetch(source, { redirect: "manual", signal: AbortSignal.timeout(5000) }),
    (err) => err.cause?.code === "ECONNREFUSED",
    "The WordPress origin must refuse connections.",
  );
}
const browser = await launchLayoutBrowser();
const report = {
  inventory: hash(file("source-inventory.json")),
  routes: manifest.oldRoutesSHA256,
  started: new Date(),
  stage: run.stage,
  sourceBase: run.sourceBase,
  wxr: snap.wxrSHA256,
  wordpress: snap.runtime,
  emdash: manifest.destinationToolchain.emdash,
  browser: browser.version(),
  node: process.version,
  firstMs: "Elapsed through response headers. Approximate first-byte time.",
  scope: "Local HTML only. No edge, region, asset transfer or switch approval.",
  rows: [],
};
try {
  const page = await browser.newPage({ offline: true });
  const normal = (text) =>
    text.normalize("NFC").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
  async function probe(entry, origin) {
    const target = origin === candidate,
      start = performance.now();
    const res = await fetch(origin + entry.url.slice(source.length), {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const headersAt = performance.now() - start,
      bytes = await res.arrayBuffer(),
      total = performance.now() - start;
    const html = new TextDecoder().decode(bytes);
    const faults = [];
    const visible = entry.status === "publish";
    if (res.status !== (visible ? 200 : 404)) faults.push("status");
    if (
      hidden.some(
        (h) => html.includes(h.title) || html.includes(h.text.slice(0, 35)),
      )
    )
      faults.push("private content");
    if (visible) {
      const result = await page.evaluate(
        ({ html, target, source }) => {
          const doc = new DOMParser().parseFromString(html, "text/html");
          const box = doc.querySelector(
            target ? ".publisher-prose" : ".wp-block-post-content",
          );
          return {
            title:
              doc.querySelector(
                target ? ".publisher-detail h1" : "h1.wp-block-post-title",
              )?.textContent ?? "",
            body: [...(box?.querySelectorAll("p,h2,h3,li") ?? [])]
              .map((e) => e.textContent)
              .join(" "),
            sourceRefs: [
              ...doc.querySelectorAll("[src],[href],[srcset]"),
            ].filter((el) =>
              ["src", "href", "srcset"].some((attr) =>
                el.getAttribute(attr)?.includes(source + "/"),
              ),
            ).length,
          };
        },
        { html, target, source },
      );
      if (normal(result.title) !== normal(entry.title)) faults.push("title");
      if (!entry.text || normal(result.body) !== normal(entry.text))
        faults.push("body");
      if (target && result.sourceRefs) faults.push("source links or media");
    }
    return {
      status: res.status,
      bytes: bytes.byteLength,
      firstMs: +headersAt.toFixed(3),
      totalMs: +total.toFixed(3),
      cache: res.headers.get("cache-control"),
      encoding: res.headers.get("content-encoding"),
      faults,
    };
  }
  for (const entry of entries) {
    const result = {
      id: entry.id,
      expected: entry.status === "publish" ? 200 : 404,
    };
    const sites =
      run.stage === "source-off" ? { candidate } : { source, candidate };
    for (let i = 0; i < 3; i++) {
      const order = Object.entries(sites);
      if (i % 2) order.reverse();
      for (const [name, origin] of order) {
        const side = (result[name] ??= { samples: [] });
        side.samples.push(await probe(entry, origin));
      }
    }
    for (const name of Object.keys(sites)) {
      const side = result[name];
      side.summary = timings(
        side.samples.map((s) => s.firstMs + " " + s.totalMs).join("\n"),
      );
      if (side.samples.some((s) => s.faults.length)) process.exitCode = 1;
    }
    report.rows.push(result);
  }
  report.outcome = process.exitCode ? "hold" : "local HTML checks passed";
  report.finished = new Date();
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
