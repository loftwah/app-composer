import test from "node:test";
import assert from "node:assert/strict";
import { compareInventory } from "../src/lib/share-project-coverage.ts";
const sha = "d".repeat(64),
  revision = "a".repeat(40);
const entry = {
  sha,
  path: "/local.jpg",
  coverage: "listed",
  matches: [{ href: "https://example.com" }],
};
const project = {
  project: "studio_1",
  source: sha,
  status: "scanned",
  entries: [entry],
};
const report = {
  format: "share-projects/1",
  release: revision,
  projects: [project],
};
const row = {
  sha,
  state: "listed",
  path: "/poster.jpg",
  uses: [{ description: "", credit: "Studio" }],
};
test("reconcile the same file through a release and withdrawal without trusting imported links", () => {
  const before = compareInventory(report, { revision, rows: [row] });
  assert.equal(before.stale, false);
  assert.equal(before.files[0].missingDescription, true);
  assert.deepEqual(before.files[0].matches, [row]);
  const after = compareInventory(report, {
    revision: "b".repeat(40),
    rows: [{ ...row, state: "withdrawn" }],
  });
  assert.equal(after.stale, true);
  assert.equal(after.files[0].state, "withdrawn");
  assert.deepEqual(after.files[0].matches, []);
});
test("retain per-project identities and omit unavailable projects and hidden-only uses", () => {
  const other = { ...project, project: "app-composer" };
  const result = compareInventory(
    {
      ...report,
      projects: [
        project,
        other,
        { project: "lost", status: "inaccessible", lastSeen: project },
      ],
    },
    {
      revision,
      rows: [
        { ...row, state: "withdrawn" },
        { ...row, state: "unlisted", uses: [{ hidden: true }] },
      ],
    },
  );
  assert.equal(result.copies.get(sha), 2);
  assert.equal(result.files.length, 2);
  assert.deepEqual(result.unavailable, ["lost"]);
  assert.equal(result.files[0].state, "unlisted");
  assert.equal(result.files[0].matches.length, 1);
  assert.equal(result.files[0].missingDescription, false);
});
test("reject ambiguous or incomplete reports", () => {
  for (const projects of [
    [],
    [project, project],
    [{ ...project, source: "HEAD" }],
    [{ ...project, entries: [entry, entry] }],
    [{ ...project, entries: [{ ...entry, sha: "broken" }] }],
  ]) {
    assert.throws(() =>
      compareInventory({ ...report, projects }, { revision, rows: [] }),
    );
  }
});
test("removed paths find local copies without reviving old credits, links or missing checkouts", () => {
  const removed = [{ ...entry, path: "/earlier.jpg" }];
  const data = {
    ...report,
    projects: [
      { ...project, removed },
      {
        project: "offline",
        status: "inaccessible",
        lastSeen: { ...project, removed },
      },
      { ...project, project: "other", entries: [], removed },
    ],
  };
  const result = compareInventory(data, { revision, rows: [row] });
  assert.equal(result.files.length, 1);
  assert.equal(result.copies.get(sha), 1);
  assert.deepEqual(result.removed, [
    {
      project: project.project,
      path: "/earlier.jpg",
      sha,
      currentPaths: ["/local.jpg"],
    },
    { project: "other", path: "/earlier.jpg", sha, currentPaths: [] },
  ]);
  for (const invalid of [
    null,
    {},
    [entry],
    [...removed, ...removed],
    [{ path: "/x", sha: "broken" }],
  ]) {
    assert.throws(() =>
      compareInventory(
        { ...report, projects: [{ ...project, removed: invalid }] },
        { revision, rows: [] },
      ),
    );
  }
});

test("same path, new bytes finds the earlier file only in the same scan", () => {
  const earlier = "e".repeat(64);
  const scan = {
    ...project,
    previous: revision,
    entries: [
      { ...entry, previousSha: earlier, previousState: "listed" },
      { path: "/saved.jpg", sha: earlier },
    ],
  };
  const data = {
    ...report,
    projects: [
      scan,
      { ...scan, project: "other", entries: [scan.entries[0]] },
      { project: "offline", status: "inaccessible", lastSeen: scan },
    ],
  };
  const result = compareInventory(data, {
    revision,
    rows: [
      row,
      { ...row, path: "/private.jpg", sha: earlier, state: "withdrawn" },
    ],
  });
  assert.equal(result.files.length, 3);
  assert.equal(result.copies.get(earlier), 1);
  assert.equal(result.files[0].state, "listed");
  assert.deepEqual(result.files[0].previous, {
    sha: earlier,
    source: revision,
    state: "withdrawn",
    currentPaths: ["/saved.jpg"],
  });
  assert.equal(result.files[1].previous, undefined);
  assert.deepEqual(result.files[2].previous.currentPaths, []);
  assert.deepEqual(result.unavailable, ["offline"]);
  assert.ok(!JSON.stringify(result).includes("/private.jpg"));
  assert.equal(
    compareInventory(data, { revision, rows: [] }).files[0].previous.state,
    "unmatched",
  );
});

test("ignore legacy replacement labels and reject ambiguous previous identities", () => {
  const scan = {
    ...project,
    previous: revision,
    entries: [{ ...entry, change: "replaced" }],
  };
  const check = (p) =>
    compareInventory({ ...report, projects: [p] }, { revision, rows: [] });
  assert.equal(check(scan).files[0].previous, undefined);
  for (const previousSha of [sha, "wrong", null, [sha]]) {
    assert.throws(() =>
      check({ ...scan, entries: [{ ...entry, previousSha }] }),
    );
  }
  for (const previous of [undefined, "HEAD", project.source]) {
    assert.throws(() =>
      check({
        ...scan,
        previous,
        entries: [{ ...entry, previousSha: "a".repeat(64) }],
      }),
    );
  }
});

test("a matching active path never restores a withdrawn use or its credit", () => {
  const hidden = {
    hidden: true,
    title: "private version",
    credit: "private credit",
  };
  const mixed = { ...row, uses: [...row.uses, hidden] };
  const result = compareInventory(report, { revision, rows: [mixed] });
  assert.deepEqual(result.files[0].matches, [row]);
  assert.equal(mixed.uses.length, 2);
});

test("Studio metadata candidates never expose names or survive removal and withdrawal", async () => {
  const { compareStorage } =
    await import("../src/lib/share-project-coverage.ts");
  const asset = {
    id: "private",
    storage: "present",
    sha256: sha,
    bytes: 42,
    title: "never disclose",
    published: true,
  };
  const snapshot = {
    format: "media-studio.storage-report/v1",
    readOnly: true,
    writes: 0,
    generatedAt: 1,
    project: { id: "private" },
    coverage: {
      liveAssets: 1,
      complete: true,
      objectChecks: true,
      objectChecksTruncated: false,
    },
    assets: [asset],
  };
  const compare = (data, rows = [row]) =>
    compareStorage(data, { revision, rows });
  const truncated = {
    ...snapshot,
    coverage: {
      ...snapshot.coverage,
      objectChecksTruncated: true,
      liveAssets: 1001,
    },
    assets: Array.from({ length: 1000 }, (_, i) => ({
      ...asset,
      id: String(i),
    })),
  };
  assert.deepEqual(compare(truncated), {
    candidates: 1000,
    noMatch: 0,
    missing: 0,
    unchecked: 1,
    partial: true,
  });
  assert.throws(() =>
    compare({ ...truncated, assets: truncated.assets.slice(1) }),
  );
  assert.deepEqual(compare(snapshot), {
    candidates: 1,
    noMatch: 0,
    missing: 0,
    unchecked: 0,
    partial: false,
  });
  for (const rows of [
    [],
    [{ ...row, state: "withdrawn" }],
    [{ ...row, state: "changed" }],
  ]) {
    assert.equal(compare(snapshot, rows).candidates, 0);
  }
  for (const storage of [
    "missing",
    "size_mismatch",
    "not_checked",
    "unknown",
  ]) {
    const summary = compare({ ...snapshot, assets: [{ ...asset, storage }] });
    assert.equal(summary.candidates, 0);
    assert.equal(summary.missing + summary.unchecked, 1);
  }
  assert.equal(
    compare({
      ...snapshot,
      coverage: { ...snapshot.coverage, objectChecks: false },
    }).unchecked,
    1,
  );
  assert.equal(
    compare({
      ...snapshot,
      coverage: { ...snapshot.coverage, objectChecksTruncated: true },
    }).partial,
    true,
  );
  assert.equal(
    compare({ ...snapshot, assets: [{ ...asset, sha256: [sha] }] }).unchecked,
    1,
  );
  for (const bad of [
    { writes: 1 },
    { project: null },
    { assets: [] },
    {
      assets: [asset, asset],
      coverage: { ...snapshot.coverage, liveAssets: 2 },
    },
  ])
    assert.throws(() => compare({ ...snapshot, ...bad }));
});
