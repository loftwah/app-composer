import type { CoverageRow } from "./share-coverage.ts";

type Entry = { path: string; sha: string };
type Project = {
  project: string;
  source: string;
  status: string;
  entries: Entry[];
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
  const visible = new Map<string, CoverageRow[]>(),
    hidden = new Set<string>();
  for (const row of release.rows) {
    if (!row.sha) continue;
    if (row.state === "withdrawn") hidden.add(row.sha);
    if (!["listed", "unlisted", "changed"].includes(row.state)) continue;
    const group = visible.get(row.sha) ?? [];
    group.push(row);
    visible.set(row.sha, group);
  }
  const projects = new Map<string, string>(),
    unavailable: string[] = [];
  const copies = new Map<string, number>();
  const files = [];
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
      (total += p.entries.length) > 50000
    )
      invalid();
    projects.set(p.project, p.source);
    const seen = new Set<string>();
    for (const entry of p.entries) {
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
      const { path, sha } = entry;
      seen.add(path);
      copies.set(sha, (copies.get(sha) ?? 0) + 1);
      const matches = visible.get(sha) ?? [];
      const state = matches.some((m) => m.state === "listed")
        ? "listed"
        : matches.some((m) => m.state === "changed")
          ? "changed"
          : matches.length
            ? "unlisted"
            : hidden.has(sha)
              ? "withdrawn"
              : "unmatched";
      files.push({
        project: p.project,
        path,
        sha,
        state,
        matches,
        missingDescription: matches.some((m) =>
          m.uses.some((u) => !u.hidden && !u.description.trim()),
        ),
      });
    }
  }
  return {
    projects,
    unavailable,
    files,
    copies,
    stale: report.release !== release.revision,
  };
}
