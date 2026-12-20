import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { assertFreshPushedMain, assertProductionEnvironment, assertProductionTarget, productionCredential } from "./deployment-target.mjs";
import { guardPromotion, validateComposition } from "./contracts.mjs";
import { compositionManifestDigest, mountedCompositionManifest, readCompositionRelease } from "./composition-release.mjs";
import { query } from "./records.mjs";
import { verifyLive } from "./verify-live.mjs";

import { isDeepStrictEqual } from "node:util";
import { validateComposedSources } from "./source-locator.mjs";

// A code-only upgrade rotates both service names. It cannot change the
// installation, its configuration, its manifest, or a permission boundary.
export function revisionManifest(lock) {
  if (lock.serviceNamespace !== undefined) throw Error("Use the existing mount procedure.");
  validateComposedSources(lock.apps);
  const manifestJson = JSON.stringify({ contract: 1, apps: lock.apps, spec: null });
  const id = compositionManifestDigest(manifestJson);
  if (id !== lock.id) throw Error("Unverified source revision digest.");
  return { id, manifestJson };
}

export function verifyRevisionPair(config, liveConfig, lock, previous, review) {
  revisionManifest(previous);
  revisionManifest(lock);
  assertProductionTarget(config, config, lock);
  assertProductionTarget(liveConfig, liveConfig, previous);
  const installation = value => value.apps.map(({commit, ...rest}) => rest);
  // A separate, explicit review of one read-only Guestbook declaration.
  // Both complete manifest hashes (including origins and commits) were checked.
  // The normal revision command still rejects every manifest change.
  const reviewed = review === "guestbook-invitation-capacity-v1" &&
    previous.id === "f006c133e6e0215c97bae01c75cc7df5b1fd66a6e04b09cb4cc1369390270313" &&
    lock.id === "25f4638da8fb5f7a8d7b403df4e316893384d0d1125c14c2f3316eccfee6ec93";
  if (review !== undefined && !reviewed) throw Error("Unexpected manifest review or source pair.");
  if (!config.account_id || config.account_id !== liveConfig.account_id ||
      !isDeepStrictEqual(config.d1_databases,liveConfig.d1_databases) ||
      (!reviewed && !isDeepStrictEqual(installation(lock),installation(previous))))
    throw Error("A revision update must preserve the production installation.");
  guardPromotion(previous, lock, previous.id);
}

export async function stageMountedComposition(revisions = false, review) {
  const git = (args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const source = git(["rev-parse", "HEAD"]);
  const workspace = git(["rev-parse", "--show-toplevel"]);
  const guard = () => {
    if (git(["status", "--porcelain"]) || git(["branch", "--show-current"]) !== "main" || process.cwd() !== workspace)
      throw new Error("Staging the mounted composition requires clean Composer main.");
    assertFreshPushedMain(source, git(["ls-remote", "https://github.com/loftwah/app-composer.git", "refs/heads/main"]));
    if (git(["rev-parse", "HEAD"]) !== source) throw new Error("Composer source changed during staging.");
  };

  assertProductionEnvironment(process.env);
  guard();
  const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
  const lock = JSON.parse(readFileSync("composition.lock.json", "utf8"));
  const candidate = revisions ? revisionManifest(lock) : mountedCompositionManifest(lock);
  if (candidate.id !== lock.id) throw new Error("The mounted composition digest differs from the reviewed lock.");
  validateComposition(lock.apps.map((app) => app.manifest));
  const origin = config.vars.PUBLIC_ORIGIN;
  assertProductionTarget(config, config, lock);
  const root = await fetch(new URL("/build.json", origin), {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "Mozilla/5.0 (AppComposer verification)" },
  });
  if (!root.ok) throw new Error("The live Composer identity could not be checked.");
  const live = await root.json();
  if (live.app !== "app-composer" || !/^[a-f0-9]{40}$/.test(live.commit))
    throw new Error("Unexpected live Composer source.");
  const liveConfig = JSON.parse(git(["show", live.commit + ":wrangler.jsonc"]));
  const previous = revisions ? JSON.parse(git(["show", live.commit + ":composition.lock.json"])) : lock;
  if (revisions) verifyRevisionPair(config, liveConfig, lock, previous, review);
  else assertProductionTarget(config, liveConfig, lock);
  await verifyLive(live.commit, previous, origin);

  const token = productionCredential(config, workspace, process.env);
  const releaseQuery = (sql, params) => query(sql, params, token);
  const records = await releaseQuery("SELECT id,state,manifest_json FROM composer_releases WHERE state='active'", []);
  const active = records[0]?.results;
  if (active?.length !== 1 || (revisions ? active[0].id !== previous.id :
      active[0].id !== lock.id && active[0].id.slice(0, 16) !== lock.serviceNamespace))
    throw new Error("The active record does not belong to the verified mounted services.");
  const current = active[0];
  if (revisions) {
    await readCompositionRelease(releaseQuery,previous);
    if (compositionManifestDigest(current.manifest_json) !== previous.id)
      throw Error("The active manifest digest changed.");
  }
  guardPromotion({ id: current.id, apps: JSON.parse(current.manifest_json).apps }, lock, current.id);
  guard();
  await releaseQuery(
    `INSERT INTO composer_releases(id,state,manifest_json)
       SELECT ?,'staged',? WHERE EXISTS (
         SELECT 1 FROM composer_releases WHERE id=? AND state='active' AND manifest_json=?
       ) AND (SELECT count(*) FROM composer_releases WHERE state='active')=1
       ON CONFLICT(id) DO NOTHING`,
    [candidate.id, candidate.manifestJson, current.id, current.manifest_json],
  );
  const staged = await readCompositionRelease(releaseQuery, lock);
  if (revisions && staged.target.manifest_json !== candidate.manifestJson)
    throw Error("The staged source differs from the reviewed revision.");
  if (staged.current?.id !== current.id || staged.current?.manifest_json !== current.manifest_json)
    throw new Error("The active record changed. Inspect the current composition before retrying.");

  for (const app of lock.apps) {
    await releaseQuery(
      `INSERT INTO composer_sources(id,repository,commit_sha,manifest_json,reviewed) VALUES(?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET repository=excluded.repository,commit_sha=excluded.commit_sha,
       manifest_json=excluded.manifest_json,reviewed=excluded.reviewed`,
      [app.id, app.repository, app.commit, JSON.stringify(app.manifest), lock.reviewed],
    );
  }
  console.log("Staged the exact mounted composition " + candidate.id + ". Service configuration and historical manifests were preserved.");
}
