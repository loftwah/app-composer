// Anonymous public reads only. A local gh login must never turn a private
// repository into a successful public check. No registration or writes.
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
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
