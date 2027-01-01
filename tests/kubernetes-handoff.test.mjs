import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, appendFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

test("download matches its sources, has no local credentials and rejects a changed manifest", () => {
  const folder = mkdtempSync(join(tmpdir(), "handoff-"));
  try {
    const bundle = "public/downloads/field-notes-v1.tgz";
    const digest = createHash("sha256")
      .update(readFileSync(bundle))
      .digest("hex");
    assert.ok(
      readFileSync("src/pages/platform.astro", "utf8").includes(digest),
    );
    const entries = execFileSync("tar", ["tzf", bundle], { encoding: "utf8" })
      .trim()
      .split("\n");
    for (const entry of entries)
      assert.match(
        entry,
        /^field-notes\/(?!.*(?:\.\.|local\.config|\.env|\.log|field\.png))[\w./-]+$/,
      );
    execFileSync("tar", ["xzf", bundle, "-C", folder]);
    for (const file of entries.filter((x) => !x.endsWith("/SHA256SUMS"))) {
      assert.deepEqual(
        readFileSync(join(folder, file)),
        readFileSync(file.replace("field-notes/", "examples/kubernetes/")),
      );
    }
    const inspect = () =>
      execFileSync("python3", [join(folder, "field-notes/review.py")], {
        stdio: "pipe",
      });
    assert.equal(JSON.parse(inspect()).providerQualified, false);
    appendFileSync(join(folder, "field-notes/fixture.json"), " ");
    assert.throws(inspect, /Unrecognised file/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
test("entry points distinguish local verification and provider qualification", () => {
  for (const file of [
    "pages/ready.astro",
    "pages/init.astro",
    "plugins/platform-page.tsx",
  ]) {
    const source = readFileSync("src/" + file, "utf8");
    assert.match(source, /href="\/platform#field-notes">[^<]*local Kubernetes/);
    assert.match(source, /Cloudflare is the default.*EKS remains unverified/);
  }
});
