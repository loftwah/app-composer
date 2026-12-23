import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("build is private, reproducible and bound to one photograph", (t) => {
  const root = mkdtempSync(join(tmpdir(), "print-test-"));
  t.after(() => rmSync(root, { recursive: true }));
  const bytes = Buffer.from([255, 216, 255, 217]);
  const chapter = {
    title: "The last tram",
    description: "A tram and the station clock.",
    intro: "Pick a print.",
    date: "Friday",
    notes: "Fiction. </script><img src=x>",
    use: "local-only",
    sha256: createHash("sha256").update(bytes).digest("hex"),
    assignments: [
      {
        label: "Time",
        task: "Frame the clock.",
        marks: [
          { label: "clock", point: [0.4, 0.2] },
          { label: "sign", point: [0.45, 0.3] },
        ],
        width: [0.3, 0.45],
        ending: "You can read the time.",
      },
      {
        label: "Place",
        task: "Keep the tram and clock.",
        marks: [
          { label: "clock", point: [0.4, 0.2] },
          { label: "tram", point: [0.7, 0.7] },
        ],
        width: [0.6, 0.85],
        ending: "The tram fills the platform.",
      },
    ],
  };
  writeFileSync(join(root, "picture"), bytes);
  function run(dest) {
    writeFileSync(join(root, "chapter"), JSON.stringify(chapter));
    return spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("build.mjs", import.meta.url)),
        "chapter",
        "picture",
        dest,
      ],
      { cwd: root },
    ).status;
  }
  assert.equal(run("first"), 0);
  const html = readFileSync(join(root, "first"), "utf8");
  assert(!html.includes("<img src=x>"));
  assert(html.includes("The last tram"));
  assert.notEqual(run("first"), 0);
  assert.equal(run("second"), 0);
  assert.equal(readFileSync(join(root, "second"), "utf8"), html);
  chapter.use = "unknown";
  assert.notEqual(run("third"), 0);
  chapter.use = "local-only";
  chapter.sha256 = "wrong";
  assert.notEqual(run("fourth"), 0);
});
