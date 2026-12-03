import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { runWorkspaceWrangler } from "../lib/get-ready/local-checks.mjs";
import { validateComposition } from "./contracts.mjs";
import {
  assertProductionEnvironment,
  assertProductionTarget,
  productionCredential,
} from "./deployment-target.mjs";
import { query } from "./records.mjs";
import { verifyLive } from "./verify-live.mjs";

const [version, lockFile, source] = process.argv.slice(2);
if (!/^[a-f0-9-]{36}$/.test(version ?? "") || !lockFile || !/^[a-f0-9]{40}$/.test(source ?? ""))
  throw new Error("Usage: node scripts/rollback.mjs <reviewed-Worker-version> <previous-lock.json> <expected-root-SHA>");

assertProductionEnvironment(process.env);
const workspace = process.cwd();
const configPath = resolve(workspace, "wrangler.jsonc");
const config = JSON.parse(readFileSync(configPath, "utf8"));
const reviewed = JSON.parse(readFileSync("composition.lock.json", "utf8"));
assertProductionTarget(config, config, reviewed);

const previous = JSON.parse(readFileSync(lockFile, "utf8"));
validateComposition(previous.apps.map((app) => app.manifest));
const credential = productionCredential(config, workspace, process.env);
const releaseQuery = (sql, params) => query(sql, params, credential);
const releaseRows = await releaseQuery(
  "SELECT id,state,manifest_json FROM composer_releases WHERE state='active' OR id=?", [previous.id],
);
const recorded = releaseRows[0]?.results ?? [];
const active = recorded.filter((release) => release.state === "active");
if (active.length !== 1) throw new Error("A single actual active release is required");
const priorRelease = recorded.find((release) => release.id === previous.id);
if (!priorRelease)
  throw new Error("The reviewed previous composition has no release record. No Worker rollback was started.");
if (!isDeepStrictEqual(JSON.parse(priorRelease.manifest_json).apps, previous.apps))
  throw new Error("The previous lock does not match its D1 release record. No Worker rollback was started.");

const current = JSON.parse(active[0].manifest_json);
const origin = config.vars.PUBLIC_ORIGIN;
const proofHeaders = { "User-Agent": "Mozilla/5.0 (AppComposer verification)" };
for (const app of current.apps) {
  const mounted = await (await fetch(origin + "/" + app.id + "/build.json", { headers: proofHeaders })).json();
  if (mounted.revision !== app.commit || mounted.dataVersion !== app.manifest.dataVersion)
    throw new Error("Live mounted source differs from its active record; resolve that discrepancy before rollback");
}
for (const app of previous.apps) {
  const activeApp = current.apps.find((candidate) => candidate.id === app.id);
  if (!activeApp || app.manifest.dataVersion !== activeApp.manifest.dataVersion ||
    app.manifest.capabilities.some((capability) => !activeApp.manifest.capabilities.includes(capability)))
    throw new Error("Unsafe rollback data/permission boundary");
}
const privateRoot = resolve(workspace, ".private");
const receiptPath = resolve(privateRoot, "rollback.json");
mkdirSync(privateRoot, { recursive: true, mode: 0o700 });
if (!lstatSync(privateRoot).isDirectory())
  throw new Error("The private rollback receipt directory is unavailable.");
const existingReceipt = lstatSync(receiptPath, { throwIfNoEntry: false });
if (existingReceipt && !existingReceipt.isFile())
  throw new Error("The private rollback receipt destination is unavailable.");
const staging = mkdtempSync(resolve(privateRoot, "rollback-"));
try {
  try {
    runWorkspaceWrangler(workspace, [
      "rollback", version, "--config", configPath, "--name", config.name, "--yes",
      "--message", "Restore reviewed compatible code only; keep current app data",
    ], {
      ...process.env, CLOUDFLARE_API_TOKEN: credential, CLOUDFLARE_ACCOUNT_ID: config.account_id,
    }, { timeout: 180000 });
  } catch {
    throw new Error("Wrangler did not confirm the rollback. Check the active Worker version before retrying.");
  }
  await verifyLive(source, previous, origin);
  const activated = await releaseQuery(`WITH eligible AS MATERIALIZED (
    SELECT id FROM composer_releases WHERE id=? AND manifest_json=?
      AND (SELECT count(*) FROM composer_releases WHERE state='active')=1
      AND EXISTS (SELECT 1 FROM composer_releases WHERE id=? AND state='active' AND manifest_json=?)
  )
  UPDATE composer_releases SET state=CASE WHEN id=? THEN 'active' ELSE 'superseded' END
    WHERE id IN (?,?) AND EXISTS (SELECT 1 FROM eligible)
    RETURNING id,state`, [
    previous.id, priorRelease.manifest_json, active[0].id, active[0].manifest_json,
    previous.id, previous.id, active[0].id,
  ]);
  if (!activated[0]?.results?.some((release) => release.id === previous.id && release.state === "active"))
    throw new Error("The Worker rollback was verified, but the release record changed. Reconcile the active record before any retry.");
  const stagedReceipt = resolve(staging, "rollback.json");
  try {
    writeFileSync(stagedReceipt, JSON.stringify({
      version, source, composition: previous.id, verified: true, dataRolledBack: false, reviewed: "2026-10-13",
    }, null, 2), { flag: "wx", mode: 0o600 });
    renameSync(stagedReceipt, receiptPath);
  } catch {
    throw new Error("Rollback was verified and recorded in D1, but the private local receipt could not be saved. Do not retry the Worker rollback.");
  }
} finally {
  rmSync(staging, { recursive: true, force: true });
}
console.log("Verified compatible executable rollback. No database or media restore was run.");
