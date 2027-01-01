import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

test("a changed Guestbook copy stops the enquiry build before emission", (t) => {
  const cwd = mkdtempSync(resolve("node_modules/.enquiry-probe-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const path of [
    "scripts/enquiry-assets.mjs",
    "docs/private-enquiries-assets.json",
  ]) {
    cpSync(path, resolve(cwd, path));
  }
  const path = "src/enquiries/enquiry-model.ts";
  cpSync(path, resolve(cwd, path));
  writeFileSync(resolve(cwd, path), "export const enquiryLimits = {};");
  for (const mode of ["--check", "--write"]) {
    const result = spawnSync(
      process.execPath,
      ["scripts/enquiry-assets.mjs", mode],
      { cwd, encoding: "utf8" },
    );
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /Guestbook source mismatch: src\/enquiries\/enquiry-model\.ts/,
    );
  }
});
