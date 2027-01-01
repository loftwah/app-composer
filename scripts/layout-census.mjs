// Regenerate from the owning checkout. Source enumeration alone never proves a visit.
import cabinetConfig from "../config/display-cabinet.json" with { type: "json" };
import { adminRows } from "./lib/admin-registration.mjs";
import { materialLedger } from "./lib/material-ledger.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { projectMapInventory } from "../src/lib/project-map-inventory.ts";
import {
  publicPageCanonical,
  publicPagePaths,
  builderPagePaths,
} from "../src/lib/public-pages.mjs";
import seed from "../docs/design-evidence/surface-design-pilot/source-census.json" with { type: "json" };

const root = fileURLToPath(new URL("../", import.meta.url));
const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const property = (obj, key) =>
  obj?.properties?.find((p) => p.name?.getText() === key)?.initializer;
const files = git(
  "ls-files",
  "-z",
  "src/pages",
  "src/plugins",
  "src/lib",
  "public",
  "lib/astro-website/template/src/pages",
)
  .split("\0")
  .filter(Boolean);
const sources = files
  .filter((path) => /^src\/(plugins|lib)\/.*\.ts$/.test(path))
  .map((path) => [path, readFileSync(root + path, "utf8")]);
const ids = new Map();
for (const [, text] of sources)
  for (const [, name, value] of text.matchAll(
    /export const (\w+)\s*=\s*["'](composer-[\w-]+)["']/g,
  ))
    ids.set(name, value);

const panels = [];
for (const [source, text] of sources) {
  if (!text.includes("definePlugin") || !text.includes("pages")) continue;
  const tree = ts.createSourceFile(source, text, ts.ScriptTarget.Latest, true);
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText() === "definePlugin"
    ) {
      const plugin = node.arguments[0],
        pages = property(property(plugin, "admin"), "pages");
      if (!pages) return;
      const name = property(plugin, "id"),
        id = name?.text?.startsWith("composer-")
          ? name.text
          : ids.get(name?.text);
      if (!id || !ts.isArrayLiteralExpression(pages))
        throw Error("Check admin registration in " + source);
      const cabinet =
        source === "src/lib/creator-plugin.ts" ? cabinetConfig : null;
      for (const row of adminRows(pages, cabinet)) {
        const path = property(row, "path")?.text,
          title = property(row, "label"),
          label =
            title && ts.isStringLiteral(title)
              ? title.text
              : title?.getText() === "cabinet.name"
                ? cabinet?.name
                : undefined;
        if (!path || !label) throw Error("Check admin path in " + source);
        panels.push({
          source,
          id,
          path,
          label,
          route: "/_emdash/admin/plugins/" + id + path,
        });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
}
const pages = files.filter(
  (p) => p.startsWith("src/pages/") && p.endsWith(".astro"),
);
const known = [...new Set([...publicPagePaths, ...builderPagePaths])];
function page(source) {
  const path =
    "/" + source.slice("src/pages/".length, -6).replace(/(^|\/)index$/, "$1");
  const dynamic = path.includes("[");
  const pattern = new RegExp(
    "^" +
      path
        .split("/")
        .map((part) =>
          part.startsWith("[...")
            ? ".+"
            : part.startsWith("[")
              ? "[^/]+"
              : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        )
        .join("/") +
      "/?$",
  );
  const paths = dynamic
    ? path === "/[...mounted]"
      ? projectMapInventory.flatMap((p) => (p.mount ? [p.mount.path] : []))
      : known.filter((candidate) => pattern.test(candidate))
    : [path];
  return {
    source,
    path,
    dynamic,
    entryCandidates: paths.map((entry) => publicPageCanonical(entry).href),
  };
}
const apps = projectMapInventory
  .filter(
    (p) =>
      p.lifecycle === "active" &&
      (p.role === "mini-app" ||
        ["prints-desktop", "media-studio"].includes(p.id)),
  )
  .map((p) => ({
    id: p.id,
    name: p.name,
    owner: p.sourceRepository,
    site: p.site,
    delivery: p.delivery,
    identity: p.verification?.identity,
    mount: p.mount && {
      url: publicPageCanonical(p.mount.path).href,
      identity: p.verification?.mountedIdentity,
      revision: p.mount.revision,
    },
  }));
const delta = (before, after) => ({
  added: after.filter((x) => !before.includes(x)),
  removed: before.filter((x) => !after.includes(x)),
});
const report = {
  schema: "composer.layout-census/1",
  owner: "loftwah/app-composer",
  revision: git("rev-parse", "HEAD"),
  evidence:
    "Source inventory only. Resolve dynamic records and verify redirects, permissions, state and layout separately.",
  changedSince: {
    revision: seed.sourceCommit,
    templates: delta(seed.astroPaths, pages),
    creatorAdmin: delta(
      seed.creatorAdminPages,
      panels.filter((p) => p.id === "composer-stacks").map((p) => p.path),
    ),
  },
  templates: pages.map(page),
  adminRegistrations: panels,
  apps,
  generatedTemplates: files.filter(
    (p) =>
      p.startsWith("lib/astro-website/template/src/pages/") &&
      p.endsWith(".astro"),
  ),
  htmlSources: files.filter(
    (p) =>
      (p.startsWith("public/") && p.endsWith(".html")) ||
      (p.startsWith("src/pages/") && p.endsWith(".html.ts")),
  ),
};
if (process.argv.includes("--materials"))
  report.materials = materialLedger(report, root);
if (process.argv.includes("--independent-actions")) {
  const { independentActions } = await import("./lib/independent-actions.mjs");
  report.independentActions = await independentActions(
    report,
    root,
    seed.currentProjectMappings,
  );
}
console.log(JSON.stringify(report, null, 2));
