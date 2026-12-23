import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  renameSync,
  symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { hash } from "node:crypto";
import { report } from "../scripts/share-source-report.mjs";

test("inventory follows committed bytes across moves, copies, replacement, withdrawal and return", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "share-index-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@example.test",
        ...args,
      ],
      { cwd },
    );
  git("init", "-q");
  const commit = () => {
    git("add", "public");
    git("commit", "-qm", "release");
  };
  const path = (n) => join(cwd, "public", n);
  mkdirSync(path(""));
  writeFileSync(path("original.png"), "art");
  writeFileSync(path("empty.vtt"), "");
  writeFileSync(path("large.mp4"), Buffer.alloc(131073, 2));
  symlinkSync("../private.png", path("symlink.png"));
  commit();
  writeFileSync(path("original.png"), "dirty");
  writeFileSync(path("local.jpg"), "local");
  const shared = {
    sha: hash("sha256", "art"),
    state: "listed",
    path: "/cover.png",
    uses: [{ hidden: true, title: "private" }, { credit: "Artist" }],
  };
  const release = {
    revision: "1".repeat(40),
    rows: [
      { ...shared, project: "A" },
      { ...shared, project: "B" },
      { ...shared, project: "C", state: "withdrawn" },
    ],
  };
  const read = (prev) => report(release, "app", cwd, prev);
  const first = await read();
  assert.deepEqual(await read(), first);
  assert.equal(first.entries.length, 3);
  assert.equal(first.entries[0].sha, hash("sha256", ""));
  assert.equal(first.entries[1].sha, hash("sha256", Buffer.alloc(131073, 2)));
  assert.deepEqual(
    first.entries[2].matches.map((r) => r.project),
    ["A", "B"],
  );
  assert(!JSON.stringify(first.entries).includes("private"));
  assert.equal(first.entries[2].matches[0].uses[0].credit, "Artist");
  await assert.rejects(report(release, "other", cwd, first));
  rmSync(path("local.jpg"));
  git("restore", "public");
  renameSync(path("original.png"), path("another.png"));
  writeFileSync(path("copy.png"), "art");
  commit();
  const moved = await read(first);
  assert.equal(moved.entries[0].change, "possible move");
  assert.deepEqual(moved.entries[0].copies, ["/copy.png"]);
  writeFileSync(path("another.png"), "new");
  rmSync(path("copy.png"));
  commit();
  const changed = await read(moved);
  assert.equal(changed.entries[0].change, "replaced");
  assert.equal(changed.entries[0].matches.length, 0);
  writeFileSync(path("original.png"), "art");
  commit();
  const restored = await read(changed);
  assert.equal(restored.entries.at(-1).change, "returned");
  assert.deepEqual(
    restored.removed.map((r) => r.path),
    ["/copy.png"],
  );
});
