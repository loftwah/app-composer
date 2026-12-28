import type { CoverageRow } from "./share-coverage.ts";

type Release = { revision: string; rows: CoverageRow[] };
export const watchLabels = {
  matched: "Matches release",
  observed: "No expected digest",
  changed: "Different from release",
  replaced: "Changed since last check",
  missing: "Not found",
  unavailable: "Couldn’t verify",
  skipped: "Over limit",
  withdrawn: "Hidden from gallery",
  absent: "Outside current check",
  copies: "Identical served files",
  gitCopies: "Matching Git files",
};
type Finding = keyof typeof watchLabels;
type Sample = {
  sha: string;
  bytes: number;
  revision: string;
  checkedAt: string;
};
type Observation = {
  path: string;
  status: "read" | "missing" | "unavailable" | "skipped" | "excluded";
  current?: Sample;
  previous?: Sample;
};
type Report = {
  format: "share-watch/1";
  revision: string;
  project: string;
  checkedAt: string;
  observations: Observation[];
};

export const watchPath =
  /^\/media-studio\/watch\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,200}$/;
export function eligible(row: CoverageRow) {
  return (
    watchPath.test(row.path) &&
    !["withdrawn", "missing"].includes(row.state) &&
    (row.uses.some((u) => !u.hidden) || (!row.uses.length && !!row.sha))
  );
}
const commit = /^[a-f0-9]{40}$/;
const date = (s: string) =>
  typeof s === "string" &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString() === s;
function invalid(): never {
  throw Error("Choose a valid watch report for this project.");
}
function sample(value: Sample) {
  const { sha, bytes, revision, checkedAt } = value;
  if (
    typeof sha !== "string" ||
    !/^[a-f0-9]{64}$/.test(sha) ||
    !Number.isSafeInteger(bytes) ||
    bytes <= 0 ||
    bytes > 128 * 1024 * 1024 ||
    typeof revision !== "string" ||
    !commit.test(revision) ||
    !date(checkedAt)
  )
    invalid();
  return { sha, bytes, revision, checkedAt };
}
// Imported reports carry observations only. Never follow a saved URL or
// accept previous links, visibility, expected digests or project membership.
export function watchReport(input: unknown) {
  const report = input as Report;
  if (
    report?.format !== "share-watch/1" ||
    typeof report.project !== "string" ||
    !/^[a-z0-9_-]{1,120}$/i.test(report.project) ||
    typeof report.revision !== "string" ||
    !commit.test(report.revision) ||
    !date(report.checkedAt) ||
    !Array.isArray(report.observations) ||
    !report.observations.length ||
    report.observations.length > 256
  )
    invalid();
  const seen = new Set<string>();
  const observations = report.observations.map(
    ({ path, status, current, previous }) => {
      if (
        typeof path !== "string" ||
        !watchPath.test(path) ||
        seen.has(path) ||
        !["read", "missing", "unavailable", "skipped", "excluded"].includes(
          status,
        ) ||
        (status === "read") !== !!current ||
        (current &&
          (current.revision !== report.revision ||
            current.checkedAt !== report.checkedAt)) ||
        (previous && previous.checkedAt > report.checkedAt)
      )
        invalid();
      seen.add(path);
      return {
        path,
        status,
        current: current ? sample(current) : undefined,
        previous: previous ? sample(previous) : undefined,
      };
    },
  );
  return {
    project: report.project,
    revision: report.revision,
    checkedAt: report.checkedAt,
    observations,
  };
}

export function compareWatch(input: unknown, release: Release) {
  const report = watchReport(input);
  const rows = release.rows.filter((r) => r.project === report.project);
  const byPath = new Map(rows.map((r) => [r.path, r]));
  const checkedPaths = new Set(report.observations.map((row) => row.path));
  const stale = report.revision !== release.revision;
  const files = report.observations.map(
    ({ path, status, current, previous }) => {
      const row = byPath.get(path);
      const active = row && eligible(row);
      const uses = active
        ? row.uses
            .filter((u) => !u.hidden)
            .map(({ title, credit, role, id, version }) => ({
              title,
              credit,
              role,
              id,
              version,
            }))
        : [];
      const expected = active
        ? [
            ...new Set(
              [
                row.sha,
                ...row.uses.filter((u) => !u.hidden).map((u) => u.expected),
              ].filter((s): s is string => !!s),
            ),
          ]
        : [];
      const state: Finding =
        row?.state === "withdrawn"
          ? "withdrawn"
          : !active || status === "excluded"
            ? "absent"
            : status !== "read"
              ? status
              : !expected.length
                ? "observed"
                : expected.every((s) => s === current?.sha)
                  ? "matched"
                  : "changed";
      const flags: Finding[] = [state];
      const copies = new Set<string>();
      const gitCopies = new Set<string>();
      if (current && active) {
        if (previous && previous.sha !== current.sha) flags.push("replaced");
        for (const other of rows)
          if (
            !checkedPaths.has(other.path) &&
            ["listed", "changed", "unlisted"].includes(other.state) &&
            other.sha === current.sha
          )
            gitCopies.add(other.path);
        if (gitCopies.size) flags.push("gitCopies");
        for (const other of report.observations) {
          const match = byPath.get(other.path);
          if (
            other.path !== path &&
            other.current?.sha === current.sha &&
            match &&
            eligible(match)
          )
            copies.add(other.path);
        }
        if (copies.size) flags.push("copies");
      }
      return {
        path,
        state,
        flags,
        uses,
        expected,
        current,
        previous,
        copies: [...copies],
        gitCopies: [...gitCopies],
      };
    },
  );
  return { ...report, stale, files };
}
