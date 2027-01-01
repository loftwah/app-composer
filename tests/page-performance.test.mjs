import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { maintainPublicUiAssets } from "../scripts/public-ui-assets.mjs";

const bundle = "web-vitals-v6.2.3.mjs";
const provenance = "page-performance-PROVENANCE.txt";
const files = [
  "page-performance.mjs",
  bundle,
  "web-vitals-LICENSE",
  provenance,
];

test("the reviewed npm bundle differs only by its missing source-map comment", () => {
  const read = (name) => readFileSync(join("public/brand", name));
  const bytes = read(bundle);
  assert(read("page-performance.mjs").includes("./" + bundle));
  assert(
    read(provenance).includes(createHash("sha256").update(bytes).digest("hex")),
  );
  assert.equal(
    createHash("sha256")
      .update(bytes)
      .update("//# sourceMappingURL=web-vitals.js.map\n")
      .digest("hex"),
    "bdf421fcbd62c2572c8b09096572262496e2bc54289bcae80c9fe94f6ca6769d",
  );
});

test("performance parity includes the licence and provenance and leaves local CSS alone", (t) => {
  const app = mkdtempSync(join(tmpdir(), "performance-check-"));
  t.after(() => rmSync(app, { recursive: true, force: true }));
  const brand = join(app, "public/brand");
  mkdirSync(brand, { recursive: true });
  writeFileSync(
    join(app, "package.json"),
    JSON.stringify({ name: "app-composer-hello" }),
  );
  writeFileSync(join(brand, "page-performance.css"), "app-owned");
  const copy = (name) =>
    copyFileSync(join("public/brand", name), join(brand, name));
  files.forEach(copy);
  const run = (mode) =>
    spawnSync(
      process.execPath,
      ["scripts/public-ui-assets.mjs", mode, "--performance-only", app],
      { encoding: "utf8" },
    );
  const clean = run("--check");
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout.match(/^Matches /gm)?.length, files.length);
  for (const name of files) {
    writeFileSync(join(brand, name), "modified");
    const check = run("--check");
    assert.equal(check.status, 1);
    assert((check.stdout + check.stderr).includes(name));
    assert.equal(readFileSync(join(brand, name), "utf8"), "modified");
    copy(name);
  }
  assert.match(run("--write").stderr, /read-only/);
  assert.throws(
    () => maintainPublicUiAssets([app], { write: true, performanceOnly: true }),
    /read-only/,
  );
});
