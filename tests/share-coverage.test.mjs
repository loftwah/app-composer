import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  renameSync,
  symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { hash } from "node:crypto";
import { releaseFiles } from "../scripts/share-release-files.mjs";
import { releaseCoverage } from "../src/lib/share-coverage.ts";
import {
  nativeShareArtwork,
  releaseArtwork,
} from "../src/lib/share-catalogue-asset.ts";
import { publishedMedia } from "../src/lib/share-library.ts";

test("release, rescan, rename, replace and withdraw a committed file without admitting local files", (t) => {
  const repo = mkdtempSync(join(tmpdir(), "release-fixture-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { cwd: repo },
    );
  git("init", "--quiet");
  const folder = join(repo, "public/campaign/spin");
  mkdirSync(folder, { recursive: true });
  const a = join(folder, "a.jpg"),
    b = join(folder, "b.jpg");
  writeFileSync(a, "source");
  writeFileSync(join(repo, "private.jpg"), "private");
  symlinkSync("../../private.jpg", join(folder, "ignore.jpg"));
  const release = () => {
    git("add", "public");
    git("commit", "-qm", "fixture");
    return releaseFiles(repo);
  };
  function inventory(index) {
    return releaseCoverage(index.paths, index, [], [], []);
  }
  const first = release();
  writeFileSync(join(folder, "untracked.jpg"), "untracked");
  assert.deepEqual(first, releaseFiles(repo));
  rmSync(join(folder, "untracked.jpg"));
  const rows = inventory(first);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].sha, hash("sha256", "source"));
  renameSync(a, b);
  const next = release();
  assert.notEqual(next.revision, first.revision);
  assert.equal(inventory(next)[0].sha, rows[0].sha);
  assert.deepEqual(next.paths, ["/campaign/spin/b.jpg"]);
  writeFileSync(b, "changed");
  assert.notEqual(inventory(release())[0].sha, rows[0].sha);
  rmSync(b);
  assert.deepEqual(inventory(release()), []);

  for (const ext of ["excalidraw", "d2", "mmd", "ass", "pdf", "pptx", "docx"])
    writeFileSync(join(folder, "edit." + ext), "original");
  writeFileSync(join(folder, "notes.txt"), "unrelated");
  const report = release();
  assert.deepEqual(report.paths, []);
  assert.equal(report.extras.length, 7);
  for (const row of inventory(report)) {
    assert.equal(row.sha, hash("sha256", "original"));
    assert.equal(row.duplicates.length, 7);
    assert.equal(row.state, "unlisted");
  }
});

test("only verified bytes match within one project and declared watch links stay unverified", () => {
  const digest = hash("sha256", "same", "base64");
  const art = releaseArtwork().find(
    (a) => a.assetId === "composer-spin-arcade-fast-food",
  );
  const path = new URL(art.original.url).pathname;
  const rows = releaseCoverage(
    [path, "/campaign/spin/repeat.jpg", "/campaign/demo/other.jpg"],
    { digests: [digest, digest, digest], extras: [] },
    ["/media-studio/watch/example.mp4"],
    [art],
    [],
  );
  const first = rows[0];
  assert.equal(first.state, "changed");
  assert.equal(first.uses[0].credit, art.credit);
  assert.equal(first.uses[0].version, art.original.version);
  assert.equal(first.duplicates.length, 2);
  assert.equal(rows[2].duplicates.length, 1);
  assert.equal(rows[3].state, "remote");
  assert.equal(
    rows.find((r) => r.path.endsWith("-thumb.webp")).state,
    "missing",
  );
});

test("withdrawn assets are private and cannot become a duplicate recommendation", () => {
  const art = releaseArtwork().find((a) => a.hiddenFromGallery);
  assert(!nativeShareArtwork().some((a) => a.assetId === art.assetId));
  const path = new URL(art.original.url).pathname;
  const rows = releaseCoverage(
    [path],
    { digests: [hash("sha256", "old", "base64")], extras: [] },
    [],
    [art],
    publishedMedia([art], []),
  );
  assert.equal(rows[0].state, "withdrawn");
  assert.deepEqual(rows[0].duplicates, []);
});

test("the two public workshop cuts share one source and fail closed when a dependency changes", async () => {
  const { workshop, verifiedWorkshopCut } =
    await import("../src/lib/creator-hub-films.ts");
  const { readFileSync } = await import("node:fs");
  const cuts = publishedMedia([], []).filter((m) => m.cut);
  assert.equal(cuts.length, 2);
  const paths = cuts.flatMap((m) => [m.file, m.thumb]);
  const encoded = (path) =>
    hash(
      "sha256",
      readFileSync(new URL("../public" + path, import.meta.url)),
      "base64",
    );
  const files = new Map(paths.map((p) => [p, encoded(p)]));
  const extras = [[workshop.transcript, encoded(workshop.transcript)]];
  const check = () =>
    cuts.filter((m) => verifiedWorkshopCut(m, files, new Map(extras)));
  const report = () =>
    releaseCoverage(
      paths,
      { digests: paths.map((p) => files.get(p)), extras },
      [],
      [],
      cuts,
    );
  assert.equal(report().length, 5);
  assert.ok(
    report().every(
      (row) =>
        row.state === "listed" &&
        row.uses.length === 1 &&
        row.uses[0].id === workshop.source &&
        row.uses[0].credit === workshop.credit,
    ),
  );
  assert.deepEqual(check(), cuts);
  files.set(paths[1], encoded(paths[3]));
  assert.deepEqual(check(), [cuts[1]]);
  assert.equal(report()[1].state, "changed");
  files.delete(paths[2]);
  assert.deepEqual(check(), []);
  files.set(paths[2], encoded(paths[2]));
  files.set(paths[1], encoded(paths[1]));
  assert.deepEqual(check(), cuts);
  extras.pop();
  assert.deepEqual(check(), []);
});

test("a current release ties the short, captions and transcript to the reviewed feature only", async () => {
  const { doomEdge } = await import("../src/lib/doom-edge.mjs");
  const media = publishedMedia([], []).filter((m) => m.href === doomEdge.path);
  const paths = [
    doomEdge.feature,
    doomEdge.short,
    doomEdge.shortCaptions,
    doomEdge.transcript,
  ];
  const index = {
    digests: paths.map(() => hash("sha256", "substitute", "base64")),
    extras: [],
  };
  const current = releaseCoverage(paths, index, [], [], media);
  assert.equal(current[0].state, "changed");
  assert.equal(current[1].uses[0].role, "Social export");
  assert.equal(current[2].uses[0].role, "Social captions");
  assert.equal(current[3].uses[0].role, "Transcript");
  assert.ok(current.slice(0, 4).every((r) => r.uses[0].id === doomEdge.path));
  assert.ok(
    releaseCoverage(paths, index, [], [], []).every(
      (r) => r.state === "unlisted" && !r.uses.length,
    ),
  );
});

test("a broadcast preview identifies both verified masters and flags a replacement or removal", async () => {
  const { default: splice } = await import(
    "../src/data/broadcast-kit-edit-splice.json",
    { with: { type: "json" } }
  );
  const media = publishedMedia([], []).filter((m) => m.href === splice.share);
  const paths = splice.masters.map((m) => m.path);
  const digests = splice.masters.map((m) =>
    Buffer.from(m.sha256, "hex").toString("base64"),
  );
  const report = () =>
    releaseCoverage(paths, { digests, extras: [] }, [], [], media);
  assert.ok(
    report()
      .slice(0, 2)
      .every(
        (r) =>
          r.state === "listed" &&
          r.uses[0].id === splice.share &&
          r.uses[0].credit === splice.licence,
      ),
  );
  digests[0] = digests[1];
  paths.pop();
  const changed = report();
  assert.equal(changed[0].state, "changed");
  assert.equal(
    changed.find((r) => r.path === splice.masters[1].path).state,
    "missing",
  );
});
