import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerShare, shareRelease } from "../scripts/share-registration.mjs";
import { report } from "../scripts/share-source-report.mjs";
import { releaseCoverage } from "../src/lib/share-coverage.ts";
import { releaseFiles } from "../scripts/share-release-files.mjs";

function fixture(t) {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "private-share-"));
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@example.test",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { encoding: "utf8" },
    ).trim();
  git("init", "-q");
  mkdirSync("public/creator-hub", { recursive: true });
  writeFileSync(
    "public/creator-hub/workshop-film-20261117.txt",
    "changed transcript",
  );
  writeFileSync("public/creator-hub/notes.txt", "private");
  writeFileSync("public/cover.png", "cover");
  git("add", "public");
  git("commit", "-qm", "release");
  return git("rev-parse", "HEAD");
}

test("registration and the offline scanner agree on a changed transcript, excluding notes", async (t) => {
  const revision = fixture(t);
  assert.throws(() => shareRelease("0".repeat(40)), /revision/);
  const snapshot = shareRelease(revision);
  const row = snapshot.rows.find((r) =>
    r.path.endsWith("workshop-film-20261117.txt"),
  );
  assert.equal(row.project, "creator-hub");
  assert.equal(row.state, "changed");
  assert.deepEqual(releaseFiles().paths, ["/cover.png"]);
  const comparison = await report(snapshot, "app-composer", process.cwd());
  assert.deepEqual(comparison.excluded, ["public/creator-hub/notes.txt"]);
  assert.equal(
    comparison.entries.find((r) => r.path === row.path).sha,
    row.sha,
  );
  assert.throws(() => registerShare(snapshot, "0".repeat(40)), /verified/);
  symlinkSync("public", ".release");
  assert.throws(() => registerShare(snapshot, revision), /local/);
  assert.deepEqual(readdirSync("public").sort(), ["cover.png", "creator-hub"]);
});

test("private per-release evidence keeps history but drops withdrawn links on the next scan", async (t) => {
  const revision = fixture(t);
  const next = "1".repeat(40);
  const index = releaseFiles();
  function save(sha, hidden) {
    const art = [
      {
        assetId: "poster",
        project: "example",
        title: "Poster",
        credit: "Artist",
        description: "Poster",
        formats: [],
        previewUrl: "/cover.png",
        hiddenFromGallery: hidden,
      },
    ];
    const rows = releaseCoverage(index.paths, index, [], art, []);
    return registerShare({ revision: sha, rows }, sha);
  }
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  const path = save(revision, false);
  assert.equal(save(revision, false), path);
  assert.equal(statSync(path).mode & 0o777, 0o600);
  const before = await report(read(path), "example", process.cwd());
  assert.equal(before.entries[0].matches[0].uses[0].credit, "Artist");
  const after = read(save(next, true));
  assert.equal(
    after.rows.find((r) => r.path === "/cover.png").state,
    "withdrawn",
  );
  assert.equal(
    (await report(after, "example", process.cwd(), before)).entries[0].matches
      .length,
    0,
  );
  assert.equal(read(path).revision, revision);
  assert.equal(readdirSync(".release/share").length, 2);
});

test("the Linkarooie chooser tracks the commissioned derivative through withdrawal", async () => {
  const { postcardGuide: guide } =
    await import("../src/lib/linkarooie-illustration.ts");
  const digest = Buffer.from(guide.expected, "hex").toString("base64");
  const check = (hidden, digests = [digest]) =>
    releaseCoverage(
      digests.map(() => guide.path),
      { digests, extras: [] },
      [],
      [],
      [],
      [{ ...guide, hidden }],
    )[0];
  assert.equal(check(false).state, "listed");
  assert.equal(check(false).project, "app-composer-showcase");
  assert.equal(check(false).uses[0].version, "new-105-v2");
  assert.equal(check(false).uses[0].href, "/share/artwork/new-105");
  assert.equal(check(false, []).state, "missing");
  assert.equal(
    check(false, [Buffer.alloc(32).toString("base64")]).state,
    "changed",
  );
  assert.equal(check(true).state, "withdrawn");
  assert.deepEqual(check(true).duplicates, []);
  assert.equal(check(false).state, "listed");
});

test("compare registered releases by project through hiding, replacement, removal and recovery", async (t) => {
  const { releaseChanges } =
    await import("../src/lib/share-release-changes.ts");
  fixture(t);
  const publish = (hidden) => {
    writeFileSync("release.json", JSON.stringify({ hidden }));
    const git = (...args) =>
      execFileSync(
        "git",
        [
          "-c",
          "user.name=Fixture",
          "-c",
          "user.email=test@example.test",
          "-c",
          "commit.gpgsign=false",
          "-c",
          "core.hooksPath=/dev/null",
          ...args,
        ],
        { encoding: "utf8" },
      ).trim();
    git("add", "public", "release.json");
    git("commit", "-qm", "release");
    const revision = git("rev-parse", "HEAD");
    const index = releaseFiles();
    const use = {
      id: "demo",
      project: "spin",
      title: "Demo",
      role: "Poster",
      credit: "Private credit",
      href: "/share/artwork/demo",
      description: "Fictional",
    };
    const rows = releaseCoverage(
      index.paths,
      index,
      [],
      [],
      [],
      [
        { ...use, path: "/cover.png", hidden },
        { ...use, project: "other", path: "/cover.png", hidden: false },
        { ...use, id: "copy", path: "/copy.png", hidden: false },
      ],
    );
    const path = registerShare({ revision, rows }, revision);
    assert.equal(registerShare({ revision, rows }, revision), path);
    return JSON.parse(readFileSync(path, "utf8"));
  };
  writeFileSync("public/copy.png", "cover");
  const initial = publish(false);
  const hidden = publish(true);
  const changes = releaseChanges(initial, hidden);
  assert.equal(changes.rows.length, 1);
  assert.equal(changes.rows[0].project, "spin");
  assert.deepEqual(changes.rows[0].changes, ["hidden", "status"]);
  assert.deepEqual(changes.rows[0].earlierCopies, ["/copy.png"]);
  assert.ok(!JSON.stringify(changes).includes("Private credit"));
  assert.deepEqual(releaseChanges(hidden, hidden).rows, []);
  writeFileSync("public/cover.png", "new bytes");
  const restored = publish(false);
  assert.deepEqual(
    releaseChanges(hidden, restored).rows.find((r) => r.project === "spin")
      .changes,
    ["restored", "replaced", "status"],
  );
  rmSync("public/copy.png");
  const missing = publish(false);
  assert.equal(releaseChanges(restored, missing).rows[0].after, "missing");
  assert.equal(readdirSync(".release/share").length, 4);
  for (const bad of [
    { ...initial, rows: [...initial.rows, ...initial.rows] },
    { ...initial, revision: missing.revision },
    { ...initial, rows: [{ ...initial.rows[0], sha: "invalid" }] },
  ]) {
    assert.throws(() => releaseChanges(bad, missing));
  }
  assert.deepEqual(releaseChanges(missing, missing).rows, []);
});
