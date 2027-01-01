import { releaseIndex } from "../src/lib/share-project-coverage.ts";
// Offline only. Run once per authorised checkout, using the owner JSON from
// /share/library/coverage?download=1. Redirect stdout to a private location.
// node scripts/share-source-report.mjs release.json project-id /checkout [previous.json]
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { reportAttachment } from "./share-release-files.mjs";
import { once } from "node:events";

const digest = /^[a-f0-9]{64}$/;
const revision = /^[a-f0-9]{40,64}$/;
const supported =
  /\.(png|webp|jpe?g|svg|gif|mp4|mp3|wav|webm|ogg|m4a|mov|avif|flac|opus|aac)$/i;

// Do not read checkout files. A local edit, Git symlink or replacement object
// must not supply a digest under the identity of a released blob.
async function scan(cwd, ref) {
  const git = (...args) =>
    execFileSync("git", ["--no-replace-objects", ...args], {
      cwd,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
  if (ref !== undefined && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(ref))
    throw Error("Use a full Git commit ID");
  // ls-tree interprets "public" relative to cwd. A nested directory
  // would silently turn a failed scan into an empty release.
  if (git("rev-parse", "--show-prefix").trim())
    throw Object.assign(Error("Select the Git checkout root."), {
      code: "ENOTROOT",
    });
  const source = git(
    "rev-parse",
    "--verify",
    (ref ?? "HEAD") + "^{commit}",
  ).trim();
  if (ref !== undefined && source !== ref)
    throw Error("Source revision changed");
  const tree = git("ls-tree", "-rzl", source, "--", "public")
    .split("\0")
    .filter(Boolean);
  const entries = [],
    excluded = [];
  for (const line of tree) {
    const [mode, kind, oid, size] = line
      .slice(0, line.indexOf("\t"))
      .trim()
      .split(/\s+/);
    const path = line.slice(line.indexOf("\t") + 1);
    if (
      kind !== "blob" ||
      !/^100(644|755)$/.test(mode) ||
      !/^public\/[a-zA-Z0-9_./-]+$/.test(path) ||
      !(supported.test(path) || reportAttachment(path))
    ) {
      excluded.push(path);
      continue;
    }
    entries.push({ path: path.slice(6), oid, size: Number(size) });
  }
  if (!entries.length) return { source, entries, excluded };
  const proc = spawn("git", ["--no-replace-objects", "cat-file", "--batch"], {
    cwd,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exit = once(proc, "close");
  proc.stdin.on("error", () => proc.kill());
  proc.stdin.end(entries.map((e) => e.oid + "\n").join(""));
  let i = 0,
    left = -1,
    header = "",
    hash;
  try {
    for await (const chunk of proc.stdout) {
      let offset = 0;
      while (offset < chunk.length) {
        if (left < 0) {
          const end = chunk.indexOf(10, offset);
          header += chunk.toString(
            "ascii",
            offset,
            end < 0 ? chunk.length : end,
          );
          if (header.length > 100) throw Error("Invalid Git response");
          if (end < 0) break;
          const entry = entries[i];
          if (!entry || header !== entry.oid + " blob " + entry.size)
            throw Error("Source object unavailable");
          left = entry.size;
          hash = createHash("sha256");
          header = "";
          offset = end + 1;
        }
        const length = Math.min(left, chunk.length - offset);
        hash.update(chunk.subarray(offset, offset + length));
        offset += length;
        left -= length;
        if (!left && offset < chunk.length) {
          if (chunk[offset++] !== 10) throw Error("Invalid object boundary");
          entries[i++].sha = hash.digest("hex");
          left = -1;
        }
      }
    }
    if ((await exit)[0] !== 0 || i !== entries.length || header)
      throw Error("Incomplete Git read");
  } finally {
    if (proc.exitCode === null) proc.kill();
  }
  return { source, entries, excluded };
}

function group(rows) {
  const map = new Map();
  for (const row of rows) {
    if (!digest.test(row.sha)) continue;
    if (!map.has(row.sha)) map.set(row.sha, []);
    map.get(row.sha).push(row);
  }
  return map;
}
export async function report(release, project, cwd, previous, ref, index) {
  if (
    !/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(project) ||
    !revision.test(release.revision) ||
    !Array.isArray(release.rows)
  )
    throw Error("Choose a project and owner release export");
  if (
    previous &&
    (previous.project !== project ||
      previous.format !== 1 ||
      !Array.isArray(previous.entries))
  )
    throw Error("Use the previous report for this project only");
  const { source, entries, excluded } = await scan(cwd, ref);
  const catalog = (index ?? releaseIndex(release.rows)).visible;
  const current = group(entries),
    before = previous?.entries ?? [],
    old = group(before);
  const prior = new Map(before.map((r) => [r.path, r.sha])),
    paths = new Set(entries.map((r) => r.path));
  const removed = new Map(
    (previous?.removed ?? []).map((r) => [r.path, r.sha]),
  );
  for (const row of entries) {
    const priorPaths = (old.get(row.sha) ?? [])
      .filter((r) => !paths.has(r.path))
      .map((r) => r.path);
    row.change = prior.has(row.path)
      ? prior.get(row.path) === row.sha
        ? "unchanged"
        : "replaced"
      : removed.get(row.path) === row.sha
        ? "returned"
        : priorPaths.length
          ? "possible move"
          : previous
            ? "added"
            : "baseline";
    if (row.change === "replaced") row.previousSha = prior.get(row.path);
    row.previousPaths = priorPaths;
    row.copies = current
      .get(row.sha)
      .filter((r) => r !== row)
      .map((r) => r.path);
    row.matches = (catalog.get(row.sha) ?? []).map(
      ({ project, path, state, uses }) => ({
        project,
        path,
        state,
        uses: uses.map(({ id, title, role, credit, version }) => ({
          id,
          title,
          role,
          credit,
          version,
        })),
      }),
    );
  }
  return {
    format: 1,
    project,
    source,
    release: release.revision,
    previous: previous?.source,
    entries,
    excluded,
    removed: [...(previous?.removed ?? []), ...before]
      .filter((e) => !paths.has(e.path))
      .map(({ path, sha }) => ({ path, sha })),
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [file, project, cwd, prior] = process.argv.slice(2);
  if (!cwd)
    throw Error(
      "Usage: node scripts/share-source-report.mjs release.json project-id /checkout [previous.json]",
    );
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  console.log(
    JSON.stringify(
      await report(read(file), project, cwd, prior && read(prior)),
    ),
  );
}
