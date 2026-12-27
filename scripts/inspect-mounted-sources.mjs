// Anonymous public reads only. A local gh login must never turn a private
// repository into a successful public check. No registration or writes.
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { publicSource, inspectManifest, manifestLimit } from "../src/lib/public-source.ts";
import lock from "../composition.lock.json" with { type: "json" };
import { manifestApiPath, validateComposedSources } from "./source-locator.mjs";

const sha = /^[a-f0-9]{40}$/;
const digest = value => "sha256:" + createHash("sha256").update(JSON.stringify(value)).digest("hex");

async function read(url, label, fetcher) {
  let response;
  try {
    response = await fetcher(url, {
      redirect: "manual", credentials: "omit", signal: AbortSignal.timeout(10000),
      headers: { "User-Agent": "App-Composer-public-source-check" },
    });
  } catch {
    throw new Error(label + " is unreachable. Retry later.");
  }
  if (response.status === 429 || response.status === 403)
    throw new Error(label + " denied access or reached a rate limit. Retry later.");
  if (response.status >= 300 && response.status < 400)
    throw new Error(label + " moved. Review the source before changing the pin.");
  if (!response.ok) throw new Error(label + " is not publicly available (HTTP " + response.status + ").");
  try {
    return await response.json();
  } catch {
    throw new Error(label + " returned unreadable JSON.");
  }
}

export async function inspectMountedSource(app, fetcher = fetch) {
  validateComposedSources([app]);
  const name = app.repository.slice("https://github.com/".length);
  const api = "https://api.github.com/";
  const path = api + "repos/" + name;
  const repo = await read(path, "Repository", fetcher);
  if (repo?.full_name !== name || repo.visibility !== "public" || repo.private !== false)
    throw new Error("Public repository identity did not match.");
  const branch = await read(path + "/branches/main", "Main branch", fetcher);
  if (branch?.name !== "main" || !sha.test(branch.commit?.sha))
    throw new Error("Could not verify the main branch.");
  const file = await read(api + manifestApiPath(app), "Pinned manifest", fetcher);
  let manifest;
  try {
    if (file?.type !== "file" || file.encoding !== "base64" || typeof file.content !== "string") throw new Error();
    manifest = JSON.parse(Buffer.from(file.content, "base64").toString("utf8"));
  } catch {
    throw new Error("Pinned app.manifest.json is unreadable.");
  }
  if (digest(manifest) !== app.manifestDigest || digest(app.manifest) !== app.manifestDigest)
    throw new Error("Pinned manifest does not match the reviewed digest.");
  const mounted = await read("https://composer.loftwah.com/" + app.id + "/build.json", "Mounted build", fetcher);
  if (mounted?.app !== app.id || mounted.revision !== app.commit)
    throw new Error("Mounted identity differs from the selected revision.");
  return { app: app.id, repository: app.repository, installed: app.commit, main: branch.commit.sha,
    manifestDigest: app.manifestDigest, matchesMain: app.commit === branch.commit.sha };
}

// Check a supplied candidate independently of the installed build. Resolve
// the root tree at the requested commit and refuse links and submodules.
export async function inspectPublicSource(input, revision, fetcher = fetch) {
  const source = publicSource(input, revision);
  const path = "https://api.github.com/repos/" + source.slug;
  const repo = await read(path, "Repository", fetcher);
  if (typeof repo?.full_name !== "string" || repo.full_name.toLowerCase() !== source.slug.toLowerCase() ||
      repo.visibility !== "public" || repo.private !== false || typeof repo.default_branch !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_./-]{0,253}$/.test(repo.default_branch) || repo.default_branch.includes(".."))
    throw new Error("Could not verify the public repository and its default branch.");
  const branch = await read(path + "/branches/" + encodeURIComponent(repo.default_branch), "Default branch", fetcher);
  const head = branch?.commit?.sha;
  if (branch?.name !== repo.default_branch || !sha.test(head)) throw new Error("Default branch did not match.");
  let tree = branch.commit.commit?.tree?.sha;
  if (head !== source.commit) {
    const comparison = await read(path + "/compare/" + source.commit + "..." + head + "?per_page=1&page=2", "Commit history", fetcher);
    if (comparison?.merge_base_commit?.sha !== source.commit)
      throw new Error("Choose a commit in the default branch history.");
    tree = comparison.merge_base_commit.commit?.tree?.sha;
  }
  if (!sha.test(tree)) throw new Error("Could not verify the commit tree.");
  const root = await read(path + "/git/trees/" + tree, "Source tree", fetcher);
  if (root?.sha !== tree || root.truncated !== false || !Array.isArray(root.tree))
    throw new Error("Could not verify the complete repository root.");
  const file = root.tree.find(entry => entry?.path === "app.manifest.json");
  if (file?.type !== "blob" || !["100644", "100755"].includes(file.mode) || !sha.test(file.sha))
    throw new Error("No regular app.manifest.json file at this revision’s root.");
  if (!Number.isInteger(file.size) || file.size < 1 || file.size > manifestLimit)
    throw new Error("The manifest must be between 1 byte and 64 KB.");
  const blob = await read(path + "/git/blobs/" + file.sha, "Manifest", fetcher);
  if (blob?.encoding !== "base64" || typeof blob.content !== "string" || blob.sha !== file.sha)
    throw new Error("Could not read the selected manifest.");
  const bytes = Buffer.from(blob.content, "base64");
  const hash = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
  if (bytes.length !== file.size || hash !== file.sha) throw new Error("Manifest content differs from the commit.");
  const pins = lock.apps.map(app => ({ ...app, routes: app.manifest.routes, capabilities: app.manifest.capabilities }));
  const result = await inspectManifest(source, bytes, pins);
  return { repository: source.repository, commit: source.commit, branch: branch.name, head,
    ...result, mode: "inspection-only" };
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.length > 2) {
  try {
    if (process.argv.length !== 4) throw new Error("Pass a public owner/repository and full commit SHA.");
    console.log(JSON.stringify(await inspectPublicSource(process.argv[2], process.argv[3]), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  validateComposedSources(lock.apps);
  for (const app of lock.apps) {
    try {
      console.log(JSON.stringify(await inspectMountedSource(app)));
    } catch (error) {
      console.error(app.id + ": " + error.message);
      process.exitCode = 1;
    }
  }
}
