// Explicitly opt in to public build reads. Local paths and owner data never
// enter requests. Only compare immutable Git trees at verified revisions.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { projectMapInventory } from "../src/lib/project-map-inventory.ts";
import { compareProjects } from "./share-project-report.mjs";
import { checkRelease } from "./check-project-release.mjs";

export async function installedReport(
  release,
  selections,
  previous,
  read = checkRelease,
) {
  const apps = projectMapInventory.filter((p) => p.verification);
  const sources = new Map(),
    destinations = [];
  if (
    !selections.length ||
    new Set(selections.map((x) => x.id)).size !== selections.length
  )
    throw Error("Choose each map ID once.");
  const first = apps.find((p) => p.delivery === "composer");
  async function confirm() {
    const platform = await read(first.id);
    if (
      !platform.release.revision ||
      platform.release.revision !== release.revision
    )
      throw Error(
        "The served Composer build and this export do not agree. Download the current release and retry.",
      );
  }
  const selected = selections.map(({ id, cwd }) => {
    const project = apps.find((p) => p.id === id);
    if (!project || !cwd)
      throw Error("Choose a mini app from /agent.md and provide its checkout.");
    return { project, cwd: resolve(cwd) };
  });
  async function observe({ id, delivery }) {
    const observation = await read(id);
    const mounted = delivery === "standalone-and-mounted";
    if (
      !observation.release.revision ||
      (mounted
        ? !["same-revision", "separate-revisions"].includes(
            observation.status,
          ) ||
          observation.composer.revision !== release.revision ||
          observation.mounted.revision !== observation.expected
        : observation.status !== "observed" ||
          (delivery === "composer" &&
            observation.release.revision !== release.revision))
    )
      throw Error(
        "Cannot confirm " +
          id +
          " at this release. Keep the previous report and check its build records.",
      );
    return observation;
  }
  await confirm();
  const independent = [];
  for (const { project, cwd } of selected) {
    const { id, sourceRepository, delivery } = project;
    const repo = sourceRepository.split("/")[1];
    const observation = await observe(project);
    const mounted = delivery === "standalone-and-mounted";
    if (delivery !== "composer") independent.push({ project, observation });
    const register = (key, record, destination) => {
      const known = sources.get(key);
      if (known && (known.cwd !== cwd || known.revision !== record.revision))
        throw Error("Conflicting checkouts or revisions for " + key);
      sources.set(key, { project: key, cwd, revision: record.revision });
      destinations.push({
        id,
        destination,
        sourceRepository,
        project: key,
        ...record,
        checkedAt: observation.checkedAt,
      });
    };
    register(repo, observation.release, mounted ? "standalone" : delivery);
    if (mounted)
      register(
        observation.mounted.revision === observation.release.revision
          ? repo
          : repo + "-mounted",
        observation.mounted,
        "mounted",
      );
  }
  const result = await compareProjects(
    release,
    [...sources.values()],
    previous,
  );
  // Composer can stay pinned while an independent host changes release.
  await Promise.all(
    independent.map(async ({ project, observation }) => {
      const current = await observe(project);
      if (
        current.release.revision !== observation.release.revision ||
        current.mounted?.revision !== observation.mounted?.revision
      )
        throw Error(
          "The release changed for " + project.id + ". Retry after it settles.",
        );
    }),
  );
  await confirm();
  return { ...result, destinations };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [file, ...args] = process.argv.slice(2);
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  const previous =
    args[0] === "--previous" ? read(args.splice(0, 2)[1]) : undefined;
  const selections = args.map((value) => {
    const at = value.indexOf("=");
    if (at < 1) throw Error("Use map-id=checkout.");
    return { id: value.slice(0, at), cwd: value.slice(at + 1) };
  });
  const result = await installedReport(read(file), selections, previous);
  console.log(JSON.stringify(result));
  if (result.totals.inaccessible) process.exitCode = 2;
}
