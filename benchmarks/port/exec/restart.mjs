// Separate process. Export a fresh working copy only from committed state.
import { DatabaseSync } from "node:sqlite";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new DatabaseSync("cache.sqlite", { readOnly: true });
try {
  const entries = db
    .prepare("SELECT name,bytes FROM files WHERE tenant=? ORDER BY name")
    .all("pilot");
  assert.deepEqual(
    entries.map((row) => row.name),
    ["handoff.json", "poster.bin", "title.txt"],
  );
  for (const row of entries)
    writeFileSync("restored/" + row.name, row.bytes, { flag: "wx" });
} finally {
  db.close();
}
