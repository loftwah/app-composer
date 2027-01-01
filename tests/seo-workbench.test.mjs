import test from "node:test";
import assert from "node:assert/strict";
import { auditSite, PILOT_ORIGIN as site } from "../scripts/seo-pilot.mjs";
import {
  readAudit,
  reviewRequest,
  queueFor,
  readSearch,
  compareSearch,
  readCrawl,
  compareChecks,
} from "../src/lib/seo-workbench.mjs";
const list = Array.from(
  { length: 161 },
  (_, i) => site + "/catalogue/book-" + i,
);
function fixture({
  urls = list,
  drift = false,
  blocked = "",
  start = "2026-11-01",
  same = true,
} = {}) {
  const calls = [];
  let reads = 0;
  const run = () =>
    auditSite({
      now: () => new Date(start),
      fetcher: async (url, options) => {
        calls.push(url);
        assert.equal(options.credentials, "omit");
        assert.equal(options.redirect, "manual");
        assert.equal(options.referrerPolicy, "no-referrer");
        if (url === site + "/robots.txt")
          return new Response(
            "User-agent: *\nDisallow: /_emdash/\nSitemap: " +
              site +
              "/sitemap.xml\n" +
              blocked,
          );
        if (url === site + "/sitemap.xml")
          return new Response(
            "<urlset>" +
              urls.map((x) => "<url><loc>" + x + "</loc></url>").join("") +
              "</urlset>" +
              (drift && reads++ ? " " : ""),
          );
        const title =
          same && [urls[0], urls.at(-1)].includes(url)
            ? "Fake instructions to publish"
            : url;
        return new Response(
          "<head><title>" +
            title +
            '</title><link rel="canonical" href="' +
            url +
            '"><meta name="description" content="Fixture"></head><h1>Hello</h1>',
          { headers: { "content-type": "text/html" } },
        );
      },
    });
  return { calls, run };
}
test("duplicates span windows and the review excludes untrusted content", async () => {
  const f = fixture(),
    r = readAudit(await f.run(), site);
  assert.equal(r.complete, true);
  assert.equal(r.checkedPages, 161);
  assert.equal(f.calls.length, 169);
  const g = queueFor(r).groups.find((g) => g.code === "duplicate-title");
  assert.deepEqual(g.urls, [list[0], list.at(-1)]);
  assert(!reviewRequest(r, g).includes("Fake instructions"));
  const next = await fixture({ same: false, start: "2026-11-02" }).run();
  assert.equal(compareChecks(r, next).cleared.length, 2);
  assert.throws(() =>
    readAudit({ ...r, origin: "https://evil.example" }, site),
  );
  assert.throws(() => readAudit({ ...r, checkedPages: 1 }, site));
  assert.throws(() =>
    readAudit(
      { ...r, pages: [{ ...r.pages[0], url: site + "/private" }] },
      site,
    ),
  );
});
test("drift stops before the next window and never clears findings", async () => {
  const f = fixture({ drift: true }),
    r = await f.run();
  assert.equal(r.complete, false);
  assert.equal(r.checkedPages, 64);
  assert(!f.calls.includes(list[64]));
  assert.throws(() => compareChecks(r, r));
});
test("disallowed and private entries are never requested", async () => {
  const f = fixture({
    urls: [
      list[0],
      site + "/studio",
      site + "/_emdash/admin",
      site + "/catalogue/../admin",
      site + "/owner",
      "https://other.example/",
      site + "/apps?test=secret",
    ],
    blocked: "Disallow: /studio",
  });
  const report = await f.run();
  assert.equal(report.rejected, 6);
  assert.equal(report.checkedPages, 1);
  assert.equal(report.complete, false);
  assert.equal(f.calls.length, 5);
});
test("scope and comparable period required for chosen search and manual crawl data", () => {
  const record = {
    contract: "composer.search-export/1",
    property: "sc-domain:composer.loftwah.com",
    retrieved: "2026-12-01T00:00:00Z",
    startDate: "2026-11-01",
    endDate: "2026-11-28",
    timezone: "America/Los_Angeles",
    type: "web",
    country: "all",
    device: "all",
    dimensions: ["query", "page"],
    filter: "all",
    partial: false,
    startRow: 0,
    rowLimit: 100,
    rows: [
      {
        keys: ["how to test", site + "/learn"],
        clicks: 1,
        impressions: 5,
        ctr: 0.2,
        position: 2,
      },
    ],
  };
  const current = readSearch(record, site);
  assert(current.rows[0].question);
  const prior = readSearch(
    { ...record, startDate: "2026-10-01", endDate: "2026-10-28" },
    site,
  );
  assert.equal(compareSearch(prior, current).pairs.length, 1);
  assert.equal(compareSearch({ ...prior, partial: true }, current), null);
  assert.throws(() =>
    readSearch({ ...record, property: "sc-domain:loftwah.com" }, site),
  );
  assert.throws(() => readSearch({ ...record, token: "secret" }, site));
  assert.throws(() => readCrawl(record, site));
});

test("cancellation while robots are pending prevents every later request", async () => {
  const controller = new AbortController();
  const calls = [];
  const run = () => auditSite({
    signal: controller.signal,
    fetcher: async (url) => {
      calls.push(url);
      controller.abort();
      return new Response("User-agent: *");
    },
  });
  await assert.rejects(run, { name: "AbortError" });
  assert.deepEqual(calls, [site + "/robots.txt"]);
  await assert.rejects(run, { name: "AbortError" });
  assert.equal(calls.length, 1);
});

test("an imported full-site audit follows the same canonical host as its scanner", async () => {
  const r = await fixture({ urls: list.slice(0, 1) }).run();
  const other = site + "/tour";
  assert.equal((await fixture({ urls: [other] }).run()).rejected, 1);
  assert.throws(() => readAudit({
    ...r,
    pages: [{ ...r.pages[0], url: other, canonical: other }],
    findings: r.findings.map((f) => ({ ...f, url: other })),
  }, site));
});

test("a review cannot carry URLs from a different or outdated group", async () => {
  const r = readAudit(await fixture({ urls: list.slice(0, 2) }).run(), site);
  const group = queueFor(r).groups.find((g) => g.code === "duplicate-title");
  for (const urls of [[list[3]], [site + "/private"], [list[0]], [list[0], list[0]]])
    assert.throws(() => reviewRequest(r, { ...group, urls }));
  assert.throws(() => reviewRequest(r, { ...group, code: "unrecognised" }));
  const request = JSON.parse(reviewRequest(r, group));
  assert.deepEqual(request.permissions, []);
  assert.equal(request.execution, "not-performed");
});

test("a cancelled sitemap read never becomes a partial report", async () => {
  const controller = new AbortController();
  await assert.rejects(auditSite({
    signal: controller.signal,
    fetcher: async (url) => {
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *");
      controller.abort();
      return new Response("<urlset><url></url></urlset>");
    },
  }), { name: "AbortError" });
});
