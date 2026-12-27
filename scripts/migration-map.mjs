// Build or check the independent, dependency-free browser entry and engine.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const temp = mkdtempSync(join(tmpdir(), "migration-map-"));
try {
  execFileSync(
    process.execPath,
    [
      fileURLToPath(import.meta.resolve("typescript/bin/tsc")),
      "--ignoreConfig",
      "--strict",
      "--skipLibCheck",
      "--target",
      "es2022",
      "--module",
      "es2022",
      "--lib",
      "es2022,dom,dom.iterable",
      "--outDir",
      temp,
      "src/miniapps/migration-map/editor.ts",
      "src/miniapps/migration-map/plan.ts",
    ],
    { stdio: "inherit" },
  );
  for (const name of ["plan.js", "editor.js"]) {
    const path = "public/migration-map/" + name;
    const output = readFileSync(join(temp, name), "utf8");
    if (process.argv[2] === "--write") writeFileSync(path, output);
    else
      assert.equal(
        readFileSync(path, "utf8"),
        output,
        "Regenerate " + name + " with node scripts/migration-map.mjs --write",
      );
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
