import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { assertFreshPushedMain, assertProductionEnvironment, assertProductionTarget, productionCredential } from "./deployment-target.mjs";
import { guardPromotion, validateComposition } from "./contracts.mjs";
import { mountedCompositionManifest, readCompositionRelease } from "./composition-release.mjs";
import { query } from "./records.mjs";
import { verifyLive } from "./verify-live.mjs";

export async function stageMountedComposition() {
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
  const candidate = mountedCompositionManifest(lock);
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
  assertProductionTarget(config, liveConfig, lock);
  await verifyLive(live.commit, lock, origin);

  const token = productionCredential(config, workspace, process.env);
  const releaseQuery = (sql, params) => query(sql, params, token);
  const records = await releaseQuery("SELECT id,state,manifest_json FROM composer_releases WHERE state='active'", []);
  const active = records[0]?.results;
  if (active?.length !== 1 || (active[0].id !== lock.id && active[0].id.slice(0, 16) !== lock.serviceNamespace))
    throw new Error("The active record does not belong to the verified mounted services.");
  const current = active[0];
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
