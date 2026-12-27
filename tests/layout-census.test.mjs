import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
