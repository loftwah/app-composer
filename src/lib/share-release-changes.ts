import type { CoverageRow } from "./share-coverage.ts";

type RecordIdentity = Pick<CoverageRow, "project" | "path" | "sha" | "state">;
type Release = { revision: string; rows: RecordIdentity[] };
const states = new Set([
  "listed",
  "unlisted",
  "withdrawn",
  "missing",
  "changed",
  "remote",
]);

// Only carry identity and recorded status across releases. An imported
// snapshot never provides a destination, credit, permission or current use.
function inventory(input: unknown) {
  const data = input as Release;
  if (
    typeof data?.revision !== "string" ||
    !/^[a-f0-9]{40}$/.test(data.revision) ||
    !Array.isArray(data.rows) ||
    !data.rows.length ||
    data.rows.length > 50000
  )
    throw Error("Choose a release export.");
  const files = new Map<string, RecordIdentity>();
  for (const row of data.rows) {
    const { project, path, sha, state } = row ?? {};
    if (
      typeof project !== "string" ||
      !/^[a-z0-9_-]{1,120}$/i.test(project) ||
      typeof path !== "string" ||
      !path.startsWith("/") ||
      path.length > 1024 ||
      /[\p{Cc}\p{Cf}]/u.test(path) ||
      !states.has(state) ||
      typeof sha !== "string" ||
      !(sha
        ? !["remote", "missing"].includes(state) && /^[a-f0-9]{64}$/.test(sha)
        : ["remote", "missing", "withdrawn"].includes(state))
    )
      throw Error("Invalid release file.");
    const key = project + "\0" + path;
    if (files.has(key)) throw Error("Duplicate release path.");
    files.set(key, { project, path, sha, state });
  }
  return { revision: data.revision, files };
}

export function releaseChanges(saved: unknown, current: unknown) {
  const before = inventory(saved),
    after = inventory(current);
  const rows = [];
  const copies = new Map<string, string[]>();
  for (const row of after.files.values()) {
    if (!row.sha || row.state === "withdrawn") continue;
    const key = row.project + "\0" + row.sha;
    const group = copies.get(key) ?? [];
    group.push(row.path);
    copies.set(key, group);
  }
  for (const key of new Set([...after.files.keys(), ...before.files.keys()])) {
    const old = before.files.get(key),
      now = after.files.get(key);
    if (old && now && old.state === now.state && old.sha === now.sha) continue;
    const { project, path } = (now ?? old)!;
    const changes = [];
    if (!old) changes.push("added");
    if (!now) changes.push("absent");
    if (now?.state === "withdrawn" && old?.state !== "withdrawn")
      changes.push("hidden");
    if (old?.state === "withdrawn" && now?.state === "listed")
      changes.push("restored");
    if (old?.sha && now?.sha && old.sha !== now.sha) changes.push("replaced");
    if (old && now && old.state !== now.state) changes.push("status");
    const matches =
      old?.sha && (old.sha !== now?.sha || now.state === "withdrawn")
        ? (copies.get(project + "\0" + old.sha) ?? [])
        : [];
    rows.push({
      project,
      path,
      changes,
      before: old?.state,
      after: now?.state,
      previousSha: old?.sha,
      sha: now?.sha,
      earlierCopies: matches.slice(0, 5),
      copyCount: matches.length,
    });
  }
  if (before.revision === after.revision && rows.length)
    throw Error("Release identities disagree for the same revision.");
  return { from: before.revision, to: after.revision, rows };
}
