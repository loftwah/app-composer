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
  assert.equal(changed.entries[0].previousSha, shared.sha);
  assert.equal(changed.previous, moved.source);
  assert.equal(changed.entries[0].matches.length, 0);
  writeFileSync(path("original.png"), "art");
  commit();
  const restored = await read(changed);
  assert.equal(restored.entries.at(-1).change, "returned");
  assert.ok(!restored.entries.some((entry) => entry.previousSha));
  assert.deepEqual(
    restored.removed.map((r) => r.path),
    ["/copy.png"],
  );
});

test("private project reports retain boundaries, last known identities and pinned versions", async (t) => {
  const { compareProjects } =
    await import("../scripts/share-project-report.mjs");
  const cwd = mkdtempSync(join(tmpdir(), "share-project-"));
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
      { cwd, encoding: "utf8" },
    ).trim();
  git("init", "-q");
  mkdirSync(join(cwd, "public"));
  const file = join(cwd, "public", "one.jpg");
  const commit = (data) => {
    writeFileSync(file, data);
    git("add", "public");
    git("commit", "-qm", "change");
    return git("rev-parse", "HEAD");
  };
  const revision = commit("one");
  const release = {
    revision,
    rows: [
      {
        sha: hash("sha256", "one"),
        state: "listed",
        project: "first",
        uses: [],
      },
    ],
  };
  const first = { project: "first", cwd, revision };
  const second = { project: "second", cwd };
  const missing = await compareProjects(release, [
    { ...second, cwd: join(cwd, "missing") },
  ]);
  const start = await compareProjects(release, [first, second], missing);
  assert.equal(start.projects[1].entries[0].change, "baseline");
  assert.equal(start.shared.length, 1);
  assert.equal(start.totals.listed, 2);
  const nested = join(cwd, "public");
  await assert.rejects(report(release, "second", nested), /checkout root/);
  const skipped = await compareProjects(
    release,
    [first, { ...second, cwd: nested }],
    start,
  );
  assert.equal(skipped.projects[1].status, "inaccessible");
  assert.equal(skipped.projects[1].removed, undefined);
  assert.deepEqual(skipped.projects[1].lastSeen.entries, [
    { path: "/one.jpg", sha: release.rows[0].sha },
  ]);
  const retry = await compareProjects(release, [first, second], skipped);
  assert.equal(retry.projects[1].entries[0].change, "unchanged");
  assert.deepEqual(retry.projects[1].removed, []);
  const lost = await compareProjects(
    release,
    [first, { ...second, cwd: join(cwd, "missing") }],
    start,
  );
  assert.equal(lost.totals.inaccessible, 1);
  assert.equal(lost.projects[1].entries, undefined);
  assert.equal(lost.shared.length, 0);
  commit("two");
  const now = await compareProjects(release, [first, second], lost);
  assert.equal(now.projects[0].entries[0].change, "unchanged");
  assert.equal(now.projects[1].previous, revision);
  assert.equal(now.projects[1].entries[0].previousSha, release.rows[0].sha);
  assert.equal(now.projects[1].entries[0].change, "replaced");
  assert.equal(now.totals.unmatched, 1);
  assert.equal(now.distinct, 2);
  const hidden = await compareProjects(
    {
      ...release,
      rows: [{ ...release.rows[0], state: "withdrawn", path: "/hidden.jpg" }],
    },
    [first, second],
    now,
  );
  assert.equal(hidden.totals.withdrawn, 1);
  assert.equal(hidden.totals.unmatched, 1);
  assert.equal(hidden.projects[0].entries[0].matches.length, 0);
  assert.ok(!JSON.stringify(hidden).includes("hidden.jpg"));
  await assert.rejects(compareProjects(release, [second, second]));
  await assert.rejects(
    compareProjects(release, [{ ...first, revision: "HEAD" }]),
  );
});
