// Only this checked-in task runs. No uploaded files or operator commands.
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import {
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import assert from "node:assert/strict";

function digest(data: Uint8Array) {
  return createHash("sha256").update(data).digest("hex");
}

export function seed(root: string) {
  const payload = Buffer.alloc(1048591);
  for (let i = 0; i < payload.length; ++i) payload[i] = i % 251;
  writeFileSync(root + "/draft.bin", payload, { flag: "wx" });
  writeFileSync(root + "/old.txt", "Superseded", { flag: "wx" });
  writeFileSync(root + "/title.txt", "Night ferry\n", { flag: "wx" });
}

// Produce a handoff manifest for the final package, with no obsolete files.
export function prepare(root: string) {
  renameSync(root + "/draft.bin", root + "/poster.bin");
  unlinkSync(root + "/old.txt");
  const poster = readFileSync(root + "/poster.bin");
  const report = {
    title: readFileSync(root + "/title.txt", "utf8").trim(),
    file: "poster.bin",
    bytes: poster.length,
    sha256: digest(poster),
  };
  writeFileSync(root + "/handoff.json", JSON.stringify(report), { flag: "wx" });
  return report;
}

export function check(root: string) {
  const report = prepare(root);
  assert.deepEqual(readdirSync(root + "/").sort(), [
    "handoff.json",
    "poster.bin",
    "title.txt",
  ]);
  assert.deepEqual(
    JSON.parse(readFileSync(root + "/handoff.json", "utf8")),
    report,
  );
  assert.equal(report.title, "Night ferry");
  assert.equal(report.bytes, 1048591);
  assert.equal(
    report.sha256,
    "c8f4464f9f9950620c13ae8803eac5090e58c86952a4dba8c5523bf10b0c1507",
  );
  return report;
}
