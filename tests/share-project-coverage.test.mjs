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
