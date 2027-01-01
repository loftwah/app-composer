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
import ts from "typescript";
import { join, resolve } from "node:path";
import { missedTypeProbes } from "../scripts/source-coverage.mjs";
import { maintainPublicUiAssets } from "../scripts/public-ui-assets.mjs";

const bundle = "web-vitals-v6.2.3.mjs";
const provenance = "page-performance-PROVENANCE.txt";
const files = [
  "page-performance.mjs",
  bundle,
  "web-vitals-LICENSE",
  provenance,
];

test("strict checking catches a bad assignment in the performance controller", () => {
  const file = resolve("src/browser/page-performance.ts");
  const config = ts.getParsedCommandLineOfConfigFile(
    resolve("tsconfig.json"),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(error) {
        throw Error(String(error.messageText));
      },
    },
  );
  assert.equal(config.options.strict, true);
  assert(config.fileNames.includes(file));
  assert.deepEqual(
    missedTypeProbes({ ...config, fileNames: [file] }, new Set([file])),
    [],
  );
});

test("the reviewed npm bundle differs only by its missing source-map comment", () => {
  const read = (name) => readFileSync(join("public/brand", name));
  const bytes = read(bundle);
  const module = new URL(import.meta.resolve("web-vitals"));
  assert.deepEqual(
    readFileSync(module),
    Buffer.concat([
      bytes,
      Buffer.from("//# sourceMappingURL=web-vitals.js.map\n"),
    ]),
  );
  assert.deepEqual(
    readFileSync(new URL("../LICENSE", module)),
    read("web-vitals-LICENSE"),
  );
  const { resolvedModule } = ts.resolveModuleName(
    "web-vitals",
    resolve("src/browser/page-performance.ts"),
    { moduleResolution: ts.ModuleResolutionKind.Bundler },
    ts.sys,
  );
  assert.equal(resolvedModule.packageId.version, "6.2.3");
  assert(resolvedModule.resolvedFileName.endsWith("/dist/modules/index.d.ts"));
  const controller = read("page-performance.mjs").toString();
  assert(controller.includes("./" + bundle));
  assert.doesNotMatch(controller, /\.d\.ts|node_modules|["']web-vitals["']/);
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
  const controller = join(brand, files[0]);
  writeFileSync(controller, "previous");
  for (const name of files.slice(1)) {
    writeFileSync(join(brand, name), "modified");
    assert.throws(
      () =>
        maintainPublicUiAssets([app], { write: true, performanceOnly: true }),
      /read-only/,
    );
    assert.equal(readFileSync(controller, "utf8"), "previous");
    assert.equal(readFileSync(join(brand, name), "utf8"), "modified");
    copy(name);
  }
  const update = run("--write");
  assert.equal(update.status, 0, update.stderr);
  assert.equal(update.stdout.match(/^Updated /gm)?.length, 1);
  assert.equal(run("--check").status, 0);
  assert.doesNotMatch(run("--write").stdout, /Updated /);
  assert.equal(
    readFileSync(join(brand, "page-performance.css"), "utf8"),
    "app-owned",
  );
});
