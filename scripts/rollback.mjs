import { execFileSync } from "node:child_process";
import { lstatSync, realpathSync, statSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { wranglerEnvironment } from "../lib/get-ready/local-checks.mjs";
import {
  activateCompositionRelease,
  compositionManifestDigest,
  readCompositionRelease,
  verifyActiveCompositionRecord,
} from "./composition-release.mjs";
import { validateComposition } from "./contracts.mjs";
import {
  assertProductionEnvironment,
  assertProductionTarget,
  productionCredential,
} from "./deployment-target.mjs";
import { query } from "./records.mjs";
import { verifyLive } from "./verify-live.mjs";

const [version, lockFile, source] = process.argv.slice(2);
if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(version ?? "") || !lockFile || !/^[a-f0-9]{40}$/.test(source ?? ""))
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
const release = await readCompositionRelease(releaseQuery, previous);
if (!release.current) throw new Error("A single actual active release is required");
const current = JSON.parse(release.current.manifest_json);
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
  const modules = resolve(realpathSync(workspace), "node_modules");
  const manifest = JSON.parse(readFileSync(resolve(modules, "cf/package.json"), "utf8"));
  const entry = realpathSync(resolve(modules, "cf/bin/cf"));
  const path = relative(modules, entry);
  if (manifest.name !== "cf" || manifest.version !== "1.1.0" || manifest.bin?.cf !== "./bin/cf" ||
      path.startsWith("..") || isAbsolute(path) || !statSync(entry).isFile())
    throw new Error("The reviewed workspace cf CLI is required for rollback.");
  const body = {
    strategy: "percentage",
    versions: [{ version_id: version, percentage: 100 }],
    annotations: { "workers/message": "Restore reviewed compatible code only; keep current app data" },
  };
  try {
    execFileSync(process.execPath, [
      entry, "workers", "deployments", "create", "--worker", config.name, "--body", JSON.stringify(body),
    ], {
      cwd: staging,
      env: wranglerEnvironment({
        ...process.env, CLOUDFLARE_API_TOKEN: credential, CLOUDFLARE_ACCOUNT_ID: config.account_id,
      }),
      timeout: 180000, stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    throw new Error("cf did not confirm the rollback. Check the active Worker version before retrying.");
  }
  await verifyLive(source, previous, origin);
  await activateCompositionRelease(releaseQuery, release);
  await verifyActiveCompositionRecord(origin, release.target);
  const stagedReceipt = resolve(staging, "rollback.json");
  try {
    writeFileSync(stagedReceipt, JSON.stringify({
      version, source, composition: previous.id,
      manifestSha256: compositionManifestDigest(release.target.manifest_json),
      verified: true, dataRolledBack: false, reviewed: "2026-10-13",
    }, null, 2), { flag: "wx", mode: 0o600 });
    renameSync(stagedReceipt, receiptPath);
  } catch {
    throw new Error("Rollback was verified and recorded in D1, but the private local receipt could not be saved. Do not retry the Worker rollback.");
  }
} finally {
  rmSync(staging, { recursive: true, force: true });
}
console.log("Verified compatible executable rollback. No database or media restore was run.");
