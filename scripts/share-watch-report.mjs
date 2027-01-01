// Only the checkout's public watch registry can supply network destinations.
// A previous observation never contributes a URL, permission or expected hash.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { downloads } from "../src/lib/share-tv-files.ts";
import { shareDownload } from "../src/lib/share-download.ts";
import { files } from "../src/lib/watch-files.ts";
import { eligible, compareWatch, watchReport } from "../src/lib/share-watch.ts";
import { shareRelease } from "./share-registration.mjs";
import { report } from "./share-source-report.mjs";

const origin = "https://composer.loftwah.com";
const options = {
  redirect: "error",
  credentials: "omit",
  cache: "no-store",
  headers: { "accept-encoding": "identity" },
};
const maxFile = 128 * 1024 * 1024;
const maxTotal = 256 * 1024 * 1024;
async function observe(path, type, fetcher, budget, signal) {
  let response;
  try {
    response = await fetcher(origin + path, {
      ...options,
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    });
    if ([404, 410].includes(response.status)) return { status: "missing" };
    const h = response.headers;
    const length = h.get("content-length");
    if (
      response.status !== 200 ||
      response.redirected ||
      h.has("content-range") ||
      h.get("content-type")?.split(";")[0].trim().toLowerCase() !==
        type.split(";")[0] ||
      !["identity", null].includes(h.get("content-encoding")) ||
      (length !== null && !/^[1-9][0-9]*$/.test(length))
    )
      return { status: "unavailable" };
    if (Number(length) > Math.min(maxFile, budget.remaining))
      return { status: "skipped" };
    const hash = createHash("sha256");
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.length;
      budget.remaining -= chunk.length;
      if (bytes > maxFile || budget.remaining < 0) return { status: "skipped" };
      hash.update(chunk);
    }
    if (!bytes || (length !== null && Number(length) !== bytes))
      return { status: "unavailable" };
    return { status: "read", sha: hash.digest("hex"), bytes };
  } catch {
    return { status: "unavailable" };
  } finally {
    await response?.body?.cancel().catch(() => {});
  }
}

export async function checkWatch(release, project, previous, fetcher = fetch) {
  const { revision } = release;
  const before = previous ? watchReport(previous) : null;
  if (before && before.project !== project)
    throw Error("Choose the same project as the previous check.");
  const rows = release.rows.filter(
    (r) =>
      r.project === project &&
      eligible(r) &&
      Object.hasOwn(files, r.path.split("/").at(-1)),
  );
  if (!rows.length && !before)
    throw Error(
      "Choose a project with a listed or committed public watch file.",
    );
  if (
    rows.length > 64 ||
    new Set(rows.map((row) => row.path)).size !== rows.length
  )
    throw Error("Check the release inventory.");
  async function confirm() {
    const response = await fetcher(origin + "/build.json", {
      ...options,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok || response.redirected)
      throw Error("Cannot confirm the served build.");
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 16384) throw Error("Check the served build record.");
      chunks.push(chunk);
    }
    const build = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (build.app !== "app-composer" || build.commit !== revision)
      throw Error(
        "The served build differs from this checkout. Retry at the current release.",
      );
  }
  await confirm();
  const checkedAt = new Date().toISOString();
  const old = new Map(
    before?.observations.map((row) => [row.path, row.current ?? row.previous]),
  );
  const observations = [];
  const budget = { remaining: maxTotal };
  const signal = AbortSignal.timeout(90000);
  for (const { path } of rows) {
    const { type } = files[path.split("/").at(-1)];
    const result =
      signal.aborted || budget.remaining <= 0
        ? { status: "skipped" }
        : await observe(path, type, fetcher, budget, signal);
    const { status, sha, bytes } = result;
    observations.push({
      path,
      status,
      current: sha ? { sha, bytes, revision, checkedAt } : undefined,
      previous: old.get(path),
    });
    old.delete(path);
  }
  for (const [path, previous] of old)
    observations.push({ path, status: "excluded", previous });
  await confirm();
  const data = {
    format: "share-watch/1",
    revision,
    project,
    checkedAt,
    observations,
  };
  return { ...data, findings: compareWatch(data, release).files };
}

// A listing may be partial. A key match supplies neither a content digest
// nor permission to publish. Keep names, validators and custom metadata local.
export async function compareBucket(release, listing) {
  const objects = new Map();
  if (!Array.isArray(listing)) throw Error("Choose a bucket listing.");
  for (const item of listing) {
    if (
      !item ||
      typeof item.key !== "string" ||
      !item.key ||
      !Number.isSafeInteger(item.size) ||
      item.size < 0 ||
      typeof item.etag !== "string" ||
      !item.etag ||
      objects.has(item.key)
    )
      throw Error("Check the bucket listing for invalid or repeated entries.");
    objects.set(item.key, { size: item.size, etag: item.etag });
  }
  const registry = new Set(Object.values(files).map((file) => file.key));
  const projects = new Map();
  for (const row of release.rows) {
    if (!eligible(row)) continue;
    const name = row.path.split("/").at(-1);
    if (!Object.hasOwn(files, name)) continue;
    const object = objects.get(files[name].key);
    const summary = projects.get(row.project) ?? {
      project: row.project,
      present: 0,
      unconfirmed: 0,
      bytes: 0,
    };
    if (object?.size) {
      summary.present++;
      summary.bytes += object.size;
    } else summary.unconfirmed++;
    projects.set(row.project, summary);
  }
  // Apply the serving route's exact part sizes and opaque validators, including
  // downloads assembled from more than one object. Never read a body here.
  const bucket = { head: async (key) => objects.get(key) };
  const request = new Request("https://local.invalid/", { method: "HEAD" });
  let confirmed = 0;
  for (const [name, parts] of downloads) {
    for (const part of parts) if (part.key) registry.add(part.key);
    if ((await shareDownload(bucket, name, request)).ok) confirmed++;
  }
  return {
    revision: release.revision,
    projects: [...projects.values()],
    downloads: { confirmed, unconfirmed: downloads.size - confirmed },
    outsideRegistry: [...objects.keys()].filter((key) => !registry.has(key))
      .length,
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const git = (...args) =>
    execFileSync("git", ["--no-replace-objects", ...args], {
      encoding: "utf8",
    }).trim();
  const revision = git("rev-parse", "HEAD");
  if (
    git("status", "--porcelain", "--untracked-files=no", "--", "public", "src")
  )
    throw Error("Use a clean release tree.");
  const release = shareRelease(revision);
  if (process.argv[2] === "--bucket") {
    const file = process.argv[3];
    if (process.argv.length !== 4 || statSync(file).size > 16 * 1024 * 1024)
      throw Error(
        "Use --bucket with a private JSON object listing up to 16 MiB.",
      );
    let listing;
    try {
      listing = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      throw Error("Choose a readable JSON bucket listing.");
    }
    const summary = await compareBucket(release, listing);
    console.log(JSON.stringify(summary));
    if (
      summary.downloads.unconfirmed ||
      summary.projects.some((p) => p.unconfirmed)
    )
      process.exitCode = 2;
  } else {
    const [project, flag, path, ...extra] = process.argv.slice(2);
    if (
      !project ||
      extra.length ||
      (flag !== undefined && (flag !== "--previous" || !path))
    )
      throw Error("Use project-id [--previous report.json].");
    if (path && statSync(path).size > 2 * 1024 * 1024)
      throw Error("Choose a smaller watch report.");
    const previous = path ? JSON.parse(readFileSync(path, "utf8")) : undefined;
    const source = await report(
      release,
      "app-composer",
      ".",
      undefined,
      revision,
    );
    const hashes = new Map(source.entries.map((e) => [e.path, e.sha]));
    if (
      release.rows.some(
        (r) => r.project === project && r.sha && hashes.get(r.path) !== r.sha,
      )
    )
      throw Error("Release inventory differs from committed public files.");
    const result = await checkWatch(release, project, previous);
    console.log(JSON.stringify(result));
    if (
      result.findings.some(
        (f) =>
          ["missing", "unavailable", "skipped", "changed"].includes(f.state) ||
          f.flags.includes("replaced"),
      )
    )
      process.exitCode = 2;
  }
}
