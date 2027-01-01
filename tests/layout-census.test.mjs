import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import cabinet from "../config/display-cabinet.json" with { type: "json" };
import { projectMapInventory } from "../src/lib/project-map-inventory.ts";

test("layout census separates templates, scoped admin routes and mounted consumers", () => {
  const report = JSON.parse(
    execFileSync(process.execPath, ["scripts/layout-census.mjs"], {
      encoding: "utf8",
    }),
  );
  const sources = execFileSync("git", ["ls-files", "src/pages/*.astro"], {
    encoding: "utf8",
  })
    .trim()
    .split("\n");
  assert.deepEqual(
    report.templates.map((p) => p.source),
    sources,
  );
  const optional = report.adminRegistrations.filter(
    (row) => row.route === "/_emdash/admin/plugins/composer-stacks/cabinet",
  );
  assert.deepEqual(
    optional.map((row) => row.label),
    cabinet.enabled ? [cabinet.name] : [],
  );
  const paths = report.adminRegistrations.map((x) => x.route);
  assert.equal(new Set(paths).size, paths.length);
  for (const suffix of [
    "composer-stacks/stacks",
    "composer-writing/desk",
    "composer-prints/prints",
    "composer-media/media",
  ])
    assert(paths.includes("/_emdash/admin/plugins/" + suffix), suffix);
  const mounted = report.templates.find((p) => p.path === "/[...mounted]");
  assert.deepEqual(
    mounted.entryCandidates.map((url) => new URL(url).pathname),
    projectMapInventory.flatMap((p) => (p.mount ? [p.mount.path] : [])),
  );
  assert(report.apps.some((a) => a.id === "media-studio"));
  assert(
    report.generatedTemplates.some((s) =>
      s.endsWith("/posts/[slug]/index.astro"),
    ),
  );
});

test("material checks extend every inventory group without inferring a render", () => {
  const report = JSON.parse(
    execFileSync(
      process.execPath,
      ["scripts/layout-census.mjs", "--materials"],
      { encoding: "utf8" },
    ),
  );
  const { rows, revision } = report.materials;
  assert.equal(revision, report.revision);
  assert.equal(
    rows.length,
    report.templates.length +
      report.adminRegistrations.length +
      report.apps.length +
      report.generatedTemplates.length +
      report.htmlSources.length,
  );
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert(
    rows.every(
      (row) =>
        row.status === "enumerated" && row.states.length && row.roles.length,
    ),
  );
  for (const panel of report.adminRegistrations) {
    const record = rows.find((row) => row.id === panel.route);
    assert.equal(
      record.component[1] === "page_load",
      panel.id === "composer-prints",
    );
  }
  assert(
    rows
      .find((r) => r.check === "material-decision")
      .states.includes("correction"),
  );
  assert(
    rows
      .find((r) => r.check === "header-material")
      .states.includes("no results"),
  );
  assert(
    rows
      .find((r) => r.check === "share-focus-material")
      .states.includes("credit"),
  );
});

test("the hosted Event trays recipe remains discoverable even when its route seed is incomplete", () => {
  const report = JSON.parse(
    execFileSync(
      process.execPath,
      ["scripts/layout-census.mjs", "--materials"],
      { encoding: "utf8" },
    ),
  );
  const trays = report.materials.rows.find(
    (r) => r.id === "src/pages/demo/examples/[...example].astro",
  );
  assert(
    trays.entry.includes(
      "https://composer.loftwah.com/demo/examples/event-trays",
    ),
  );
  assert(trays.states.includes("Moss retained on reopen"));
  assert.equal(trays.check, "benchmarks/asset-hunter/event-trays/check.mjs");
});

test("conditional admin pages follow the cabinet setting and reject unknown spreads", async () => {
  const { default: ts } = await import("typescript");
  const { adminRows } = await import("../scripts/lib/admin-registration.mjs");
  const pages = (source) =>
    ts.createSourceFile("pages.ts", source, ts.ScriptTarget.Latest, true)
      .statements[0].expression;
  const rows = pages("[1, ...(cabinet.enabled ? [2] : []), 3]");
  for (const enabled of [true, false])
    assert.deepEqual(
      adminRows(rows, { enabled }).map((n) => n.text),
      enabled ? ["1", "2", "3"] : ["1", "3"],
    );
  assert.throws(() => adminRows(pages("[...discover()]"), {}), /Unknown admin/);
});
