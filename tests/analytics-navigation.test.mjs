import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { matchPages } from "../src/lib/admin-page-search.ts";

test("Workspace outcomes has one name and the former search still works", () => {
  const link = ["Workspace outcomes", "/outcomes"];
  const pages = [["Project analytics", "/projects"], link];
  assert.deepEqual(matchPages(pages, "analytics & outcomes"), [link]);
  assert.deepEqual(matchPages(pages, "metrics"), [link]);
  assert.deepEqual(matchPages([pages[0]], "workspace outcomes"), []);
  const source = (file) =>
    readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  assert.match(
    source("lib/creator-plugin.ts"),
    /path: "\/outcomes", label: "Workspace outcomes"/,
  );
  assert.match(source("plugins/outcomes.tsx"), /<h1>Workspace outcomes<\/h1>/);
  assert.match(
    source("plugins/project-analytics-admin.tsx"),
    /href=\{workspaceOutcomesPath\}>Workspace outcomes</,
  );
});
