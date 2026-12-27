// Owner-local only. No writes, uploads or changes to visibility.
// node scripts/share-project-report.mjs release.json [--previous last.json] project=checkout ... > next.json
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { report } from "./share-source-report.mjs";

// Compare an explicit set of authorised local Git trees. Source matches are
// evidence about bytes, never an instruction to merge or release a record.
export async function compareProjects(release, sources, previous) {
  if (
    !Array.isArray(release.rows) ||
    !/^[a-f0-9]{40,64}$/.test(release.revision)
  )
    throw Error("Use a private Maestro release export");
  if (
    previous &&
    (previous.format !== "share-projects/1" ||
      !Array.isArray(previous.projects))
  )
    throw Error("Use the previous project report");
  if (
    !sources.length ||
    new Set(sources.map((s) => s.project)).size !== sources.length
  )
    throw Error("Choose unique project IDs");
  const projects = [],
    byDigest = new Map();
  const withdrawn = new Set(
    release.rows.filter((r) => r.state === "withdrawn").map((r) => r.sha),
  );
  const totals = {
    eligible: 0,
    excluded: 0,
    inaccessible: 0,
    listed: 0,
    changed: 0,
    unlisted: 0,
    withdrawn: 0,
    unmatched: 0,
  };
  for (const { project, cwd, revision } of sources) {
    if (!/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(project) || !cwd)
      throw Error("Use project=checkout");
    const prior = previous?.projects.find((x) => x.project === project);
    let current;
    try {
      current = await report(
        release,
        project,
        cwd,
        prior?.status === "inaccessible" ? prior.lastSeen : prior,
        revision,
      );
    } catch (error) {
      if (!error.code && error.status == null) throw error;
      // A failed read does not establish withdrawal. Keep only identity
      // for next time. Never present old release links as current matches.
      const last = prior?.lastSeen ?? prior;
      projects.push({
        project,
        status: "inaccessible",
        lastSeen: last?.entries && {
          format: 1,
          project,
          source: last.source,
          removed: last.removed,
          entries: last.entries.map(({ path, sha }) => ({ path, sha })),
        },
      });
      totals.inaccessible++;
      continue;
    }
    projects.push({ ...current, status: "scanned" });
    totals.excluded += current.excluded.length;
    for (const entry of current.entries) {
      totals.eligible++;
      const states = new Set(entry.matches.map((m) => m.state));
      entry.coverage =
        ["listed", "changed", "unlisted"].find((s) => states.has(s)) ??
        (withdrawn.has(entry.sha) ? "withdrawn" : "unmatched");
      totals[entry.coverage]++;
      if (!byDigest.has(entry.sha)) byDigest.set(entry.sha, new Set());
      byDigest.get(entry.sha).add(project);
    }
  }
  const shared = [...byDigest]
    .filter(([, p]) => p.size > 1)
    .map(([sha, p]) => ({ sha, projects: [...p] }));
  return {
    format: "share-projects/1",
    release: release.revision,
    totals,
    distinct: byDigest.size,
    shared,
    projects,
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [file, ...args] = process.argv.slice(2);
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  const previous =
    args[0] === "--previous" ? read(args.splice(0, 2)[1]) : undefined;
  const sources = args.map((value) => {
    const at = value.indexOf("=");
    if (at < 1) throw Error("Use project=checkout");
    return { project: value.slice(0, at), cwd: value.slice(at + 1) };
  });
  console.log(
    JSON.stringify(await compareProjects(read(file), sources, previous)),
  );
}
