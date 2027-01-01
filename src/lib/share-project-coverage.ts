import type { CoverageRow } from "./share-coverage.ts";

type Entry = { path: string; sha: string };
type Project = {
  project: string;
  source: string;
  status: string;
  previous?: string;
  entries: (Entry & { previousSha?: string })[];
  removed?: Entry[];
};
type Report = { format: string; release: string; projects: Project[] };
const revision = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const invalid = () => {
  throw Error("Choose a project comparison JSON file.");
};

// An imported report is a list of local identities. Never use its links,
// editorial metadata, publication states or claims of permission.
export function compareInventory(
  input: unknown,
  release: { revision: string; rows: CoverageRow[] },
) {
  const report = input as Report;
  if (
    report?.format !== "share-projects/1" ||
    typeof report.release !== "string" ||
    !revision.test(report.release) ||
    !Array.isArray(report.projects) ||
    !report.projects.length ||
    report.projects.length > 250
  )
    invalid();
  const { visible, releaseState } = releaseIndex(release.rows);
  const projects = new Map<string, string>(),
    unavailable: string[] = [];
  const copies = new Map<string, number>();
  const files = [];
  const removed = [];
  let total = 0;
  for (const p of report.projects) {
    if (
      typeof p?.project !== "string" ||
      !/^[a-z0-9_-]{1,120}$/i.test(p.project) ||
      projects.has(p.project) ||
      unavailable.includes(p.project)
    )
      invalid();
    if (p.status === "inaccessible") {
      unavailable.push(p.project);
      continue;
    }
    if (
      p.status !== "scanned" ||
      typeof p.source !== "string" ||
      !revision.test(p.source) ||
      !Array.isArray(p.entries) ||
      (p.removed !== undefined && !Array.isArray(p.removed)) ||
      (total += p.entries.length + (p.removed?.length ?? 0)) > 50000
    )
      invalid();
    projects.set(p.project, p.source);
    const seen = new Set<string>();
    const currentPaths = new Map<string, string[]>();
    function validate(entry: Entry) {
      if (
        typeof entry?.path !== "string" ||
        !entry.path.startsWith("/") ||
        entry.path.length > 1024 ||
        /[\p{Cc}\p{Cf}]/u.test(entry.path) ||
        seen.has(entry.path) ||
        typeof entry.sha !== "string" ||
        !/^[a-f0-9]{64}$/.test(entry.sha)
      )
        invalid();
      seen.add(entry.path);
    }
    for (const entry of p.entries) {
      validate(entry);
      const { path, sha } = entry;
      const paths = currentPaths.get(sha) ?? [];
      paths.push(path);
      currentPaths.set(sha, paths);
    }
    for (const entry of p.entries) {
      const { path, sha } = entry;
      copies.set(sha, (copies.get(sha) ?? 0) + 1);
      const matches = visible.get(sha) ?? [];
      const state = releaseState(sha);
      const old = entry.previousSha;
      if (
        old !== undefined &&
        (typeof old !== "string" ||
          !/^[a-f0-9]{64}$/.test(old) ||
          old === sha ||
          typeof p.previous !== "string" ||
          !revision.test(p.previous) ||
          p.previous === p.source)
      )
        invalid();
      files.push({
        project: p.project,
        path,
        sha,
        state,
        matches,
        previous:
          old === undefined
            ? undefined
            : {
                source: p.previous!,
                sha: old,
                state: releaseState(old),
                currentPaths: currentPaths.get(old) ?? [],
              },
        missingDescription: matches.some((m) =>
          m.uses.some((u) => !u.hidden && !u.description.trim()),
        ),
      });
    }
    // Only compare local identities in the same scanned project. Never
    // restore a former release link or add old paths to current copy counts.
    for (const entry of p.removed ?? []) {
      validate(entry);
      removed.push({
        project: p.project,
        path: entry.path,
        sha: entry.sha,
        currentPaths: currentPaths.get(entry.sha) ?? [],
      });
    }
  }
  return {
    removed,
    projects,
    unavailable,
    files,
    copies,
    stale: report.release !== release.revision,
  };
}

// Shared by single-file checks, local Git scans and the owner comparison.
export function releaseIndex(rows: CoverageRow[]) {
  const visible = new Map<string, CoverageRow[]>(),
    hidden = new Set<string>();
  for (const row of rows) {
    if (!/^[a-f0-9]{64}$/.test(row.sha)) continue;
    if (row.state === "withdrawn") hidden.add(row.sha);
    if (!["listed", "unlisted", "changed"].includes(row.state)) continue;
    const group = visible.get(row.sha) ?? [];
    group.push({ ...row, uses: row.uses.filter((use) => !use.hidden) });
    visible.set(row.sha, group);
  }
  function releaseState(sha: string) {
    const matches = visible.get(sha) ?? [];
    return matches.some((m) => m.state === "listed")
      ? "listed"
      : matches.some((m) => m.state === "changed")
        ? "changed"
        : matches.length
          ? "unlisted"
          : hidden.has(sha)
            ? "withdrawn"
            : "unmatched";
  }
  return { visible, releaseState };
}
