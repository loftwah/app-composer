import assert from "node:assert/strict";
import {
  auditComposerSEO as audit,
  PILOT_ORIGIN as site,
} from "../../scripts/seo-pilot.mjs";
import { check } from "./_checks.mjs";

export const id = "sqa-01";
export const name =
  "Can a search audit tell a broken page from a missing measurement?";
const canonical = (path) => `<link rel="canonical" href="${site}${path}">`;
const desc = '<meta name="description" content="Short description">';
const corpus = {
  "/ok": [200, canonical("/ok") + desc, []],
  "/missing": [200, "", ["missing-description", "missing-canonical"]],
  "/conflict": [
    200,
    canonical("/conflict") + canonical("/other") + desc + desc,
    ["multiple-canonicals", "multiple-descriptions"],
  ],
  "/excluded": [
    200,
    canonical("/excluded") + desc + '<meta name="robots" content="noindex">',
    ["sitemap-noindex"],
  ],
  "/redirect": [302, "", ["page-unreachable"]],
  "/slow": [429, "", ["page-unavailable"]],
  "/offline": [503, "", ["page-unavailable"]],
  "/render": [
    200,
    canonical("/render") + '<script>document.title="Client title"</script>',
    ["missing-description"],
  ],
};
const watched = new Set(Object.values(corpus).flatMap((row) => row[2]));
export async function run() {
  const requested = [];
  const fetcher = async (url, options) => {
    requested.push(url);
    assert.equal(options.redirect, "manual");
    const path = new URL(url).pathname;
    if (path === "/robots.txt")
      return new Response(
        "Disallow: /_emdash/\nSitemap: " + site + "/sitemap.xml",
      );
    if (path === "/sitemap.xml")
      return new Response(
        "<urlset>" +
          [
            ...Object.keys(corpus).map((p) => site + p),
            site + "/private/draft",
            "https://other.invalid/",
          ]
            .map((u) => "<loc>" + u + "</loc>")
            .join("") +
          "</urlset>",
      );
    const [status, tags] = corpus[path];
    return new Response(
      `<head><title>${path}</title>${tags}</head><body><h1>Local fixture</h1></body>`,
      {
        status,
        headers: {
          "Content-Type": "text/html",
          Location: "https://other.invalid/",
        },
      },
    );
  };
  const report = await audit({ fetcher });
  const bounded = await audit({ fetcher, maxPages: 1 });
  const missing = await audit({
    fetcher: async () => new Response("", { status: 503 }),
  });
  return [
    check("truth", "Match the declared rules on each page", () => {
      for (const [path, [, , expected]] of Object.entries(corpus)) {
        const found = report.findings
          .filter((r) => r.url === site + path && watched.has(r.code))
          .map((r) => r.code);
        assert.deepEqual(found.sort(), [...expected].sort(), path);
      }
      return "Eight responses. Nine expected findings on the declared rules.";
    }),
    check(
      "scope",
      "Keep external and private entries out of the fetch list",
      () => {
        assert.deepEqual(requested, [
          ...[
            "/robots.txt",
            "/sitemap.xml",
            ...Object.keys(corpus),
            "/robots.txt",
            "/sitemap.xml",
            "/ok",
          ].map((p) => site + p),
        ]);
        assert.equal(
          report.findings.filter((r) => r.code === "unsafe-sitemap-entry")
            .length,
          2,
        );
        return "Every request used the fixture transport. No redirects followed.";
      },
    ),
    check("coverage", "Keep incomplete reports visible", () => {
      assert.equal(bounded.checkedPages, 1);
      assert.equal(missing.checkedPages, 0);
      assert.ok([bounded, missing, report].every((r) => !r.complete));
      assert.equal(
        report.pages.find((p) => p.url === site + "/render").title,
        "/render",
      );
      return "Server HTML only. No browser rendering, ranking or traffic measurement.";
    }),
  ];
}
