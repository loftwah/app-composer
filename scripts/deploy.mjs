import { assertReleasePackage } from "./package-get-ready.mjs";
import { assertMcpReleasePackage } from "./package-get-ready-mcp.mjs";
import {
  createGitHubAdapter,
  createReleaseRun,
  COMPOSER_LIMIT_MS,
} from "../lib/delivery/release-timing.mjs";
import { verifyLive } from "./verify-live.mjs";
import { maestroPublicOrigin } from "../src/lib/public-pages.mjs";
import { auditPublication } from "./audit-publication.mjs";
import { readFileSync } from "node:fs";
import { readCfOutput } from "./cf-output.mjs";
import { claimMount } from "./mount-promotion.mjs";
import { query } from "./records.mjs";
import {
  activateCompositionRelease,
  compositionManifestDigest,
  readCompositionRelease,
  verifyActiveCompositionRecord,
} from "./composition-release.mjs";
import { assertReceiptCounterSchema } from "../lib/usage/schema.mjs";
import { execFileSync } from "node:child_process";
import { isSupportedNode, wranglerEnvironment } from "../lib/get-ready/local-checks.mjs";
import {
  assertProductionEnvironment,
  assertProductionTarget,
  assertFreshPushedMain,
  parseAdminSecrets,
  snapshotAdminSecrets,
  readEmdashEncryptionSecrets,
  combineDeploymentSecrets,
  assertEmptyPluginStoresForFreshKey,
  productionCredential,
} from "./deployment-target.mjs";
assertProductionEnvironment(process.env);
const extra = process.argv.slice(2);
const installedConnections = extra.length === 2 && extra[0] === "--promote-mount" &&
  extra[1] === "--installed-connections";
const prepareMount = installedConnections || (extra.length === 1 && extra[0] === "--promote-mount");
const resume = extra.length === 2 && extra[0] === "--resume-mount" &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(extra[1]) ? extra[1] : undefined;
if (
  (!prepareMount && !resume && extra.some((arg) => !["--miniapp-secrets", "--emdash-key"].includes(arg))) ||
  new Set(extra).size !== extra.length
)
  throw new Error("Unsupported deploy option");
const connecting = extra.includes("--miniapp-secrets");
const replacingEmdashKey = extra.includes("--emdash-key");
const validatedAdminSecrets = connecting
  ? parseAdminSecrets(
      readFileSync(".private/miniapp-admin-secrets.json", "utf8"),
    )
  : null;
const validatedEmdashSecrets = replacingEmdashKey
  ? readEmdashEncryptionSecrets(process.cwd())
  : null;
const validatedSecrets = combineDeploymentSecrets(
  validatedAdminSecrets,
  validatedEmdashSecrets,
);
const run = (args) => execFileSync("git", args, { encoding: "utf8" }).trim();
// Fail early when a global shim selected a different Node line.
function assertSelectedRuntime() {
  if (!isSupportedNode(process.versions.node)) {
    const manifest = JSON.parse(readFileSync("package.json", "utf8"));
    throw new Error(
      `Node ${process.versions.node} is outside the release toolchain ${manifest.engines.node}. Select the .node-version default (or .mise.toml) before rebuilding; no remote action was taken.`,
    );
  }
  const pnpm = /(?:^|\s)pnpm\/(\d+\.\d+\.\d+)/.exec(
    process.env.npm_config_user_agent ?? "",
  )?.[1];
  console.log(
    `Release runtime: Node ${process.versions.node}${pnpm ? `, pnpm ${pnpm}` : ""}`,
  );
}
assertSelectedRuntime();
if (run(["status", "--porcelain"]))
  throw new Error("Commit the reviewed source before deploying");
const sha = run(["rev-parse", "HEAD"]);
const guard = () => {
  if (
    run(["branch", "--show-current"]) !== "main" ||
    run(["rev-parse", "HEAD"]) !== sha ||
    run(["rev-parse", "origin/main"]) !== sha ||
    run(["status", "--porcelain"])
  )
    throw new Error("Production requires clean pushed reviewed main.");
  let remote;
  try {
    remote = run(["ls-remote", "--exit-code", "origin", "refs/heads/main"]);
  } catch {
    throw Error(
      "Current remote main could not be verified. No new remote action was authorised.",
    );
  }
  assertFreshPushedMain(sha, remote);
};
guard();
const cfg = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const lock = JSON.parse(readFileSync("composition.lock.json", "utf8"));
assertProductionTarget(cfg, cfg, lock);
let github = null;
try {
  github = createGitHubAdapter({ repo: "loftwah/app-composer" });
} catch (error) {
  console.error(
    "Delivery SLA alert reporting is unavailable; a redacted pending event will be queued. " +
      error.message,
  );
}
const releaseRun = createReleaseRun({
  repo: "loftwah/app-composer",
  project: "app-composer",
  sha,
  releasePath: "scripts/deploy.mjs",
  kind: "worker-production",
  receiptDir: ".release/timing",
  firstEditAt: process.env.COMPOSER_FIRST_EDIT_AT,
  targetMs: COMPOSER_LIMIT_MS,
  limitMs: COMPOSER_LIMIT_MS,
  github,
});
// Use the same pnpm and Node selected by the release launcher.
const pnpmCommand = () => {
  const execpath = process.env.npm_execpath;
  if (!execpath) return ["pnpm", []];
  if (/\.(?:c|m)?js$/.test(execpath)) return [process.execPath, [execpath]];
  return [execpath, []];
};
const runPnpm = (args) => {
  const [file, prefix] = pnpmCommand();
  return execFileSync(file, [...prefix, ...args], { stdio: "inherit" });
};
const stage = async (name, work) => {
  const started = performance.now();
  const result = await releaseRun.stage(name, work);
  const durationMs = performance.now() - started;
  console.log(
    "Release gate passed: " +
      name +
      " (" +
      (durationMs / 1000).toFixed(1) +
      "s)",
  );
  return result;
};
let promotion;
let recoverMount;
try {
const credential = await stage("production D1 access", async () => {
  const token = productionCredential(cfg, process.cwd(), process.env);
  try {
    const result = await query("SELECT 1 AS accessible", [], token);
    if (result[0]?.results?.[0]?.accessible !== 1) throw new Error("Unexpected database response");
  } catch {
    throw new Error("The selected credential could not read the Composer production database.");
  }
  return token;
});
const releaseEnv = wranglerEnvironment({
  ...process.env, CLOUDFLARE_API_TOKEN: credential, CLOUDFLARE_ACCOUNT_ID: cfg.account_id,
});
const runReleaseCf = (args, stdio = "inherit") => {
  const [file, prefix] = pnpmCommand();
  return execFileSync(file, [...prefix, "cf", ...args], {
    stdio, env: releaseEnv,
  });
};
const releaseQuery = (sql, params) => query(sql, params, credential);
const compositionRelease = await stage("exact composition release record", () =>
  readCompositionRelease(releaseQuery, lock),
);
promotion = await claimMount(releaseQuery,compositionRelease,sha,resume);
if (prepareMount !== Boolean(promotion && !resume))
  throw Error("For a staged mount change use pnpm compose:promote exactly once. For unchanged pins use pnpm deploy.");
let checkBase, prepareServices, confirmMount, verifyRoot, releaseMount, observed;
if (promotion) {
  const {history} = await import("./mount-recovery.mjs");
  const {servingStage} = await import("./mount-stage.mjs");
  confirmMount = async () => {
    observed = servingStage(await history(cfg,credential),sha,promotion.claim,observed);
  };
}
if (prepareMount) {
  const {deployment,history,verifyBase} = await import("./mount-recovery.mjs");
  const read = () => history(cfg,credential);
  const before = deployment((await read())[0]);
  if (before.sha === sha) throw Error("The candidate must have a distinct root revision for the zero traffic rehearsal.");
  const current = compositionRelease.current;
  const {isDeepStrictEqual} = await import("node:util");
  const installation = apps => apps.map(({commit,...app})=>app);
  if (!isDeepStrictEqual(installation(JSON.parse(current.manifest_json).apps),installation(lock.apps)) ||
      (JSON.parse(current.manifest_json).serviceNamespace ?? current.id.slice(0,16)) === (lock.serviceNamespace ?? lock.id.slice(0,16)))
    throw Error("Automatic promotion requires unchanged installation settings and new service names.");
  const verify = () => verifyBase(before,current,cfg.vars.PUBLIC_ORIGIN,maestroPublicOrigin);
  await verify();
  checkBase = async () => {
    if (deployment((await read())[0]).id !== before.id) throw Error("Serving deployment changed during preparation.");
  };
  const {promoteComposition} = await import("./promotion-boundary.mjs");
  const {rehearseRoot} = await import("./root-rehearsal.mjs");
  prepareServices = () => promoteComposition({workspace:process.cwd(),installedConnections,
    checkRoot:inputs=>{ verifyRoot = rehearseRoot({...inputs,source:sha}); },
    env:{...process.env,CLOUDFLARE_API_TOKEN:credential}});
  const {stageMount,versionList} = await import("./mount-stage.mjs");
  releaseMount = async () => {
    const result = await stageMount({
      before, source:sha, claim:promotion.claim, worker:cfg.name, read, guard, verifyBase:verify,
      list:()=>versionList(cfg,credential),
      verifyClaim:()=>claimMount(releaseQuery,compositionRelease,sha,promotion.claim),
      upload:message=>{
        verifyRoot();
        runReleaseCf(["workers","versions","create","--prebuilt","--message",message]);
      },
      deploy:body=>runReleaseCf(["workers","deployments","create","--worker",cfg.name,"--body",JSON.stringify(body)],"pipe"),
      probe:fetcher=>verifyRelease(fetcher,(_name,work)=>work(),false),
    });
    observed = result.serving;
    recoverMount = result.restore;
    console.log("Paired promotion (ms)", JSON.stringify(result.timings));
  };
}
const inventory = await stage("Share inventory", async () => {
  const { shareRelease } = await import("./share-registration.mjs");
  return shareRelease(sha);
});
if (!resume) {
await stage("dependency audit", () =>
  runPnpm(["run", "audit"]),
);
await stage("production build", () => runPnpm(["build"]));
assertReleasePackage(
  JSON.parse(readFileSync("public/downloads/get-ready-core.json", "utf8")),
  readFileSync("public/downloads/get-ready-core.tgz"),
  sha,
);
assertMcpReleasePackage(
  JSON.parse(readFileSync("public/downloads/get-ready-mcp.json", "utf8")),
  readFileSync("public/downloads/get-ready-mcp.tgz"),
  sha,
);
readCfOutput(process.cwd(), cfg);
const upload = ["deploy", "--prebuilt", "--no-provision", "--message", "App Composer " + sha];
// Another independent Composer release can advance main while local checks and build run.
// origin/main is a cache; re-read the provider before migrations and upload.
guard();
// The workspace schema ships with the Worker. Applying recorded migrations here is
// idempotent and prevents a release serving a page whose tables do not exist yet.
await stage("remote D1 migrations", () =>
  runReleaseCf(["d1", "migrations", "apply", cfg.d1_databases[0].database_id, "--dir", "migrations"]),
);
const usageSchema = await releaseQuery(
  "SELECT sql FROM sqlite_schema WHERE type='table' AND name='composer_usage'",
);
assertReceiptCounterSchema(usageSchema[0]?.results?.[0]?.sql);
console.log("Release gate passed: receipt counter schema");
guard();
// This read-only inspection runs after all local checks/builds, directly before
// the existing code+secret upload. Any current plugin data refuses replacement.
if (replacingEmdashKey) {
  await stage("empty plugin stores before initial key recovery", () =>
    assertEmptyPluginStoresForFreshKey(releaseQuery),
  );
  guard();
}
if (promotion) {
  await checkBase();
  await stage("paired service preparation", prepareServices);
  guard();
  await checkBase();
  verifyRoot();
  await promotion.upload();
  guard();
  verifyRoot();
}
if (promotion) await stage("zero traffic rehearsal and promotion", releaseMount);
else {
const snapshot = validatedSecrets
  ? snapshotAdminSecrets(validatedSecrets, process.cwd())
  : null;
await stage("Worker upload", () => {
  try {
    if (snapshot) {
      try {
        runReleaseCf(
          [...upload, "--secrets-file", snapshot.path],
          ["ignore", "pipe", "pipe"],
        );
      } catch {
        throw Error(
          "The secret-bearing Worker upload could not be confirmed. Inspect deployment identity before retrying; private CLI output was suppressed.",
        );
      }
    } else
      runReleaseCf(upload);
  } finally {
    snapshot?.remove();
  }
});
}
}
async function verifyRelease(fetcher, measure, live) {
await measure("live source and pinned services", () =>
  verifyLive(sha, lock, cfg.vars.PUBLIC_ORIGIN, maestroPublicOrigin, undefined, fetcher),
);
if (live && promotion) await measure("serving mount deployment", confirmMount);
const publication = await measure("live publication privacy", () =>
  Promise.all([
    auditPublication(maestroPublicOrigin, {fetcher}),
    auditPublication(cfg.vars.PUBLIC_ORIGIN, {
      fetcher, shellPath: "/ready",
      downloads: [
        "/downloads/get-ready-core.tgz",
        "/downloads/get-ready-mcp.tgz",
        "/downloads/cloudflare-extension.zip",
      ],
    }),
  ]),
);
console.log(JSON.stringify(publication));
if (publication.some((site) => !site.ok))
  throw Error("Live publication privacy verification failed.");
await measure("anonymous administration boundary", async () => {
  for (const path of [
    "/_emdash/admin/setup",
    "/_emdash/api/users",
    "/_emdash/api/setup/status",
    "/_emdash/api/plugins/composer-miniapps/read?app=guestbook&action=snapshot",
  ]) {
    const res = await fetcher("https://composer.loftwah.com" + path, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (AppComposer verification)" },
    });
    const location = res.headers.get("location"),
      redirect = location
        ? new URL(location, "https://composer.loftwah.com")
        : null;
    const accessLogin =
      [302, 303].includes(res.status) &&
      redirect?.hostname === cfg.vars.CF_ACCESS_TEAM_DOMAIN &&
      redirect.pathname.startsWith("/cdn-cgi/access/login");
    if (res.status !== 403 && !accessLogin)
      throw new Error(
        "Unauthenticated administration boundary failed: " + path,
      );
  }
});
// An edge can still serve the previous revision after the first successful read.
await measure("confirm live identity after publication checks", () =>
  verifyLive(sha, lock, cfg.vars.PUBLIC_ORIGIN, maestroPublicOrigin, undefined, fetcher),
);
}
try {
  await verifyRelease(fetch, stage, true);
} catch (failure) {
  if (recoverMount) {
    try {
      await recoverMount();
      console.error("Previous Worker and both mounted revisions restored and verified. Reconcile the held claim before retrying.");
    } catch {
      console.error("Recovery unconfirmed. Hold the promotion and reconcile Cloudflare traffic and D1 before retrying.");
    }
  }
  throw failure;
}
await stage("release record", async () => {
  if (promotion) {
    await confirmMount();
    guard();
  }
  await activateCompositionRelease(releaseQuery, compositionRelease, promotion);
  await verifyActiveCompositionRecord(cfg.vars.PUBLIC_ORIGIN, compositionRelease.target);
  if (promotion) await promotion.finish();
});
console.log("Verified active composition " + lock.id + " with manifest " +
  compositionManifestDigest(compositionRelease.target.manifest_json));
console.log("Verified exact live Composer source " + sha);
await stage("private Share registration", async () => {
  const { registerShare } = await import("./share-registration.mjs");
  console.log("Private Share inventory saved to " + registerShare(inventory, sha));
});
const receipt = await releaseRun.finish({
  status: "passed",
  target: "https://composer.loftwah.com",
  liveRevision: sha,
});
console.log(
  "Release guard " +
    receipt.status +
    ": " +
    (receipt.totalMs / 1000).toFixed(1) +
    "s (target " +
    (receipt.targetMs / 1000).toFixed(0) +
    "s, limit " +
    (receipt.limitMs / 1000).toFixed(0) +
    "s)",
);
const editMs = receipt.notes.firstEditToLiveIdentityMs;
if (Number.isFinite(editMs)) {
  console.log(
    "First edit to verified production " + (editMs / 1000).toFixed(3) + "s (" +
    (receipt.notes.firstEditToGuardStartMs / 1000).toFixed(3) + "s before checks). " +
    (editMs >= receipt.limitMs ? "Release time limit reached." :
      ((receipt.limitMs - editMs) / 1000).toFixed(1) + "s left for the live workflow."),
  );
} else {
  console.log("First edit time unknown. Set COMPOSER_FIRST_EDIT_AT for the next release.");
}
if (receipt.status === "over-budget") {
  const slowest = receipt.stages.reduce((a, b) =>
    b.durationMs > a.durationMs ? b : a,
  );
  console.log(
    "Delivery SLA breach recorded; slowest stage was " +
      slowest.name +
      " (" +
      (slowest.durationMs / 1000).toFixed(1) +
      "s). Alert state: " +
      receipt.alert.state +
      (receipt.alert.issue ? " issue #" + receipt.alert.issue : "") +
      ".",
  );
}
} catch (error) {
  if (promotion) {
    try { await promotion.abandon(); }
    catch { console.error("Mount cleanup unconfirmed. Inspect composer_mount_promotion before retrying."); }
  }
  await releaseRun.fail(error);
  throw error;
}
