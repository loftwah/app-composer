import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("Share prints the public hosts and keeps the working link in the handoff", () => {
  const folder = mkdtempSync(join(tmpdir(), "share-direction-"));
  const destination = "https://composer.loftwah.com/share?sort=newest#gallery";
  try {
    const file = join(folder, "brief.json");
    writeFileSync(file, JSON.stringify({
      id: "gallery", project: "Maestro", audience: "Editors", outcome: "Open Share",
      baseline: "Library", destination, identity: "Maestro launcher", evidence: "Public gallery",
      lettering: ["Share", destination, "maestro.loftwah.com/apps"],
      directions: ["wide", "detail"].map(id => ({
        id, hypothesis: "The work identifies the tool", scene: "A print", treatment: id,
      })),
    }));
    const result = JSON.parse(execFileSync(process.execPath,
      ["scripts/prepare-share-art.mjs", "--brief", file], {encoding:"utf8"}));
    assert.deepEqual(result.lettering, ["Share", "composer.loftwah.com", "maestro.loftwah.com"]);
    assert.ok(result.handoff.includes(destination));
    assert.ok(result.jobs.every(job => !job.prompt.includes("/share?") && !job.prompt.includes("/apps")));
  } finally {
    rmSync(folder, {recursive:true, force:true});
  }
});
