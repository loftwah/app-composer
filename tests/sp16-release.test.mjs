import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packInstrument } from "../scripts/sp16-release.mjs";
test("The release carries the complete instrument module graph in one response", () => {
  const dir = mkdtempSync(join(tmpdir(), "sp16-"));
  try {
    cpSync("public/sp16", dir, { recursive: true });
    const manifest = packInstrument(dir);
    const bytes = readFileSync(join(dir, "studio.js"), "utf8");
    assert.doesNotMatch(bytes, /\bimport\s*[(]|\bfrom\s*["']\.\//);
    assert.ok(
      bytes.includes(manifest.integrity["studio.css"]) &&
        bytes.includes(manifest.integrity["play.css"]),
    );
    assert.ok(bytes.includes("release.json"));
    assert.equal(manifest.integrity[""], "");
    assert.equal(manifest.integrity["follow.html"], "");
    for (const [name, digest] of Object.entries(manifest.integrity))
      if (name && !name.endsWith(".html")) assert.match(digest, /^sha384-/);
    assert.deepEqual(packInstrument(dir), manifest);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
