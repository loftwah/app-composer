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

function catalogueFixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "share-catalogue-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.test",
        ...args,
      ],
      { cwd, encoding: "utf8" },
    ).trim();
  const put = (path, data) =>
    writeFileSync(
      join(cwd, path),
      typeof data === "string" ? data : JSON.stringify(data),
    );
  const sha = (text) => hash("sha256", text);
  git("init", "-q");
  return { cwd, git, put, sha };
}

test("LDraw counts only committed catalogue evidence and never promotes derivative matches", async (t) => {
  const { cwd, git, put, sha } = catalogueFixture(t);
  for (const dir of [
    "catalogue",
    "public/portfolio/thumbs",
    "public/compositions",
    "public/architecture/draw",
  ])
    mkdirSync(join(cwd, dir), { recursive: true });
  const project = "app-composer-ldraw";
  put("public/app.manifest.json", {
    contract: 1,
    id: "ldraw",
    repository: "https://github.com/loftwah/" + project,
  });
  put("catalogue/projects.json", [{ key: "draw" }]);
  const asset = {
    project: "draw",
    id: "hero",
    status: "documented",
    file: "/portfolio/hero.webp",
    thumb: "/portfolio/thumbs/hero.webp",
    sourceSha: sha("source"),
    derivativeSha: sha("derivative"),
    subtitle: "private caption",
    credit: "private credit",
  };
  const scene = {
    project: "draw",
    id: "stage",
    status: "documented",
    preview: "/compositions/stage.webp",
    scene: "/compositions/stage.excalidraw",
    previewSha256: sha("preview"),
    sceneSha256: sha("scene"),
  };
  const architecture = {
    ...scene,
    id: "draw-map",
    preview: "/architecture/draw/preview.webp",
    scene: "/architecture/draw/overview.excalidraw",
    sourceRevision: "a".repeat(40),
    summary: "private summary",
  };
  put("public" + asset.file, "derivative");
  put("public" + asset.thumb, "small");
  for (const record of [scene, architecture]) {
    put("public" + record.preview, "preview");
    put("public" + record.scene, "scene");
  }
  put("catalogue/compositions.json", [scene]);
  put("catalogue/architecture.json", [architecture]);
  const save = (assets) => {
    put("catalogue/assets.json", assets);
    git("add", ".");
    git("commit", "-qm", "inventory");
    return git("rev-parse", "HEAD");
  };
  const first = save([asset]);
  const compare = async (rows = [], ref) =>
    report({ revision: "1".repeat(40), rows }, project, cwd, undefined, ref);
  const original = { sha: asset.sourceSha, state: "unlisted", uses: [] };
  put("public" + asset.file, "dirty");
  put("catalogue/assets.json", "broken");
  const result = await compare([original]);
  const counts = result.ldraw;
  assert.deepEqual(counts, {
    status: "checked",
    derivatives: 1,
    thumbnails: 1,
    scenes: 2,
    architecture: 1,
    compositions: 1,
    missingDescriptions: 1,
    sourceMatches: 1,
    unmatchedPaths: 6,
    rejected: 0,
  });
  assert.equal(result.entries.length, 6);
  assert(result.entries.every((e) => !e.matches.length));
  assert.doesNotMatch(JSON.stringify(counts), /hero|private|webp|[a-f0-9]{64}/);
  for (const row of [
    { ...original, state: "withdrawn" },
    { ...original, state: "changed" },
    { ...original, sha: sha("later source") },
    { ...original, access: "private" },
    { ...original, state: "listed", uses: [{ hidden: true }] },
  ]) {
    assert.equal((await compare([row])).ldraw.sourceMatches, 0);
  }
  assert.equal(
    (
      await compare([
        { ...original, sha: asset.derivativeSha, state: "withdrawn" },
      ])
    ).ldraw.derivatives,
    0,
  );
  assert.equal(
    (await report({ revision: "1".repeat(40), rows: [] }, "other", cwd)).ldraw,
    undefined,
  );
  const restricted = await compare([
    original,
    { ...original, state: "withdrawn" },
  ]);
  assert.equal(restricted.ldraw.sourceMatches, 0);
  assert.equal(restricted.ldraw.derivatives, 0);
  put("public" + asset.file, "derivative");
  for (const change of [
    { file: "/portfolio/../hero.webp" },
    { thumb: "/portfolio/hero.webp" },
    { derivativeSha: sha("wrong") },
    { sourceSha: "bad" },
    { hidden: true },
    { access: "private" },
    { status: "withdrawn" },
    { project: "unknown" },
  ]) {
    save([{ ...asset, ...change }]);
    const { ldraw } = await compare([original]);
    assert.equal(ldraw.derivatives, 0);
    assert.equal(ldraw.sourceMatches, 0);
    assert.equal(ldraw.rejected, 1);
  }
  put("catalogue/architecture.json", [
    { ...architecture, status: "withdrawn" },
  ]);
  put("public" + scene.scene, "changed");
  save([asset]);
  const changed = await compare();
  assert.equal(changed.ldraw.compositions, 0);
  assert.equal(changed.ldraw.architecture, 0);
  assert.deepEqual((await compare([original], first)).ldraw, counts);
  save([asset, asset]);
  assert.equal((await compare()).ldraw.derivatives, 0);
  put("public/app.manifest.json", {
    contract: 1,
    id: "ldraw",
    repository: "https://example.test/other",
  });
  save([asset]);
  assert.deepEqual((await compare()).ldraw, { status: "unavailable" });
  git("restore", "--source", first, "public/app.manifest.json");
  rmSync(join(cwd, "catalogue/projects.json"));
  symlinkSync("../private.json", join(cwd, "catalogue/projects.json"));
  save([asset]);
  assert.deepEqual((await compare()).ldraw, { status: "unavailable" });
});

test("identity and artwork manifests use one path, digest and optional size comparison", async (t) => {
  const { cwd, git, put, sha } = catalogueFixture(t);
  for (const dir of ["public/brand", "docs/brand"])
    mkdirSync(join(cwd, dir), { recursive: true });
  const identity = "public/brand/identity-sharing-20261018.json";
  const artwork = "docs/brand/artwork-20261018.json";
  const master = "public/brand/linkcheck-identity-20261018-master.png";
  const icon = "public/brand/linkcheck-icon-20261018-16.png";
  const scene = "public/brand/linkcheck-art-v4-master.png";
  const curator = "public/brand/linkarooie-curator-20261018-master.png";
  const jpg = "public/brand/linkcheck-share-20261018.jpg";
  put(master, "master");
  put(icon, "icon");
  put(scene, "scene");
  put(curator, "art");
  put(jpg, "new");
  const m = {
    date: "2026-10-18",
    app: "linkcheck",
    identity: "linkcheck",
    files: {
      [master]: sha("master"),
      [icon]: sha("icon"),
      [jpg]: sha("original"),
    },
    preservedSceneSource: { path: scene, sha256: sha("scene") },
  };
  const art = {
    format: "linkarooie.artwork",
    version: 1,
    date: m.date,
    master: curator,
    files: [
      { path: curator, bytes: 3, sha256: sha("art") },
      { path: icon, bytes: 9, sha256: sha("icon") },
      { path: "public/brand/absent.png", bytes: 4, sha256: sha("demo") },
      { path: "public/brand/font.woff2", bytes: 4, sha256: sha("font") },
    ],
  };
  function save() {
    git("add", ".");
    git("commit", "-qm", "test");
    return git("rev-parse", "HEAD");
  }
  put(identity, m);
  put(artwork, art);
  const first = save();
  const check = async (name, rows = [], ref) =>
    (
      await report(
        { rows, revision: "1".repeat(40) },
        "app-composer-" + name,
        cwd,
        undefined,
        ref,
      )
    ).artwork;
  const expected = {
    status: "checked",
    matched: 3,
    unmatchedPaths: 3,
    changed: 1,
    missing: 0,
    excluded: 0,
    rejected: 0,
    masters: 2,
  };
  assert.deepEqual(await check("linkcheck"), expected);
  assert.deepEqual(await check("showcase-mounted"), {
    ...expected,
    matched: 1,
    unmatchedPaths: 1,
    masters: 1,
    missing: 1,
    excluded: 1,
  });
  assert.deepEqual(await check("guestbook"), { status: "unavailable" });
  assert.equal(await check("other"), undefined);
  for (const restricted of [
    { state: "withdrawn", uses: [] },
    { state: "listed", uses: [{ hidden: true }] },
  ]) {
    assert.deepEqual(
      await check("linkcheck", [{ sha: sha("icon"), ...restricted }]),
      { ...expected, matched: 2, unmatchedPaths: 2, rejected: 1 },
    );
  }
  for (const digest of [sha("new"), sha("original")]) {
    const result = await check("linkcheck", [
      { sha: digest, state: "withdrawn", uses: [] },
    ]);
    assert.equal(result.changed, 0);
    assert.equal(result.rejected, 1);
  }
  const listed = await check("linkcheck", [
    { sha: sha("icon"), state: "listed", uses: [] },
  ]);
  assert.deepEqual(listed, { ...expected, unmatchedPaths: 2 });
  put(identity, { ...m, access: "private" });
  put(artwork, {
    ...art,
    files: [
      ...art.files,
      art.files[0],
      { path: "public/brand/../hidden.png", bytes: 3, sha256: sha("art") },
      { path: scene, bytes: 5, sha256: sha("scene"), hidden: true },
      { path: master, bytes: 6, sha256: sha("master"), visibility: "private" },
    ],
  });
  save();
  assert.deepEqual(await check("linkcheck"), { status: "unavailable" });
  assert.deepEqual(await check("linkcheck", [], first), expected);
  const denied = await check("showcase");
  assert.equal(denied.rejected, 5);
  assert.equal(denied.matched, 0);
  assert.doesNotMatch(JSON.stringify(denied), /hidden|brand|[a-f0-9]{64}/);
});
