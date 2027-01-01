// Builds one isolated, clearly fictional copy of this checkout for the native
// admin journey evidence. It never reads owner data, never deploys and never
// touches production. The copy lives under one explicit temporary root and is
// removed by `--clean` or by the operator's own cleanup step.
//
// Usage (node 22.23.4 or newer is required by Astro):
//   node docs/evidence/admin-journey-20261025/prepare-fixture.mjs \
//     --source "$PWD" \
//     --root /private/var/folders/.../opencode/lane-a-20261025 \
//     --origin http://localhost:4337
//
// The fixture seams are deliberately narrow and recorded in fixture.json:
//   1. the Cloudflare Access wrapper is replaced by EmDash's own passkey auth
//      (the production entry is never used here);
//   2. the site origin, PUBLIC_ORIGIN and the overview read guard point at the
//      local fixture origin;
//   3. provider service bindings, routes and cron triggers are removed so no
//      request can leave the machine.
// Nothing in this file is a product change and no seam is written back to the
// source checkout.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  lstatSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  nativeFixtureEnv,
  ownedNativeDevPid,
} from "../../../scripts/lib/native-fixture-process.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const index = process.argv.indexOf("--" + name);
  return index < 0 ? fallback : process.argv[index + 1];
};
const source = resolve(arg("source", resolve(here, "../../..")));
const root = resolve(arg("root", ""));
const origin = arg("origin", "http://localhost:4337");
const app = join(root, "app");
const hash = (value) => createHash("sha256").update(value).digest("hex");

if (!arg("root"))
  throw Error("Pass --root with one explicitly owned temporary directory.");
const guard = join(root, "OWNED.md");
if (!root.includes("/opencode/") || root.startsWith(source + "/"))
  throw Error(
    "The fixture root must be an owned directory outside the checkout.",
  );
mkdirSync(root, { recursive: true });
writeFileSync(
  guard,
  "Owned by docs/evidence/admin-journey-20261025/prepare-fixture.mjs\n",
);

if (process.argv.includes("--clean")) {
  if (ownedNativeDevPid(app))
    spawnSync(
      process.execPath,
      [join(app, "node_modules/astro/bin/astro.mjs"), "dev", "stop"],
      { cwd: app, stdio: "ignore", env: nativeFixtureEnv() },
    );
  rmSync(app, { recursive: true, force: true });
  rmSync(guard, { recursive: true, force: true });
  console.log(JSON.stringify({ cleaned: true, root }));
  process.exit(0);
}

if (!existsSync(join(source, "package.json")))
  throw Error("--source must be this checkout.");
if (ownedNativeDevPid(app))
  spawnSync(
    process.execPath,
    [join(app, "node_modules/astro/bin/astro.mjs"), "dev", "stop"],
    { cwd: app, stdio: "ignore", env: nativeFixtureEnv() },
  );
for (let attempt = 0; attempt < 10; attempt++) {
  try {
    rmSync(app, { recursive: true, force: true });
    break;
  } catch (error) {
    if (attempt === 9) throw error;
    await new Promise((yes) => setTimeout(yes, 300));
  }
}
// APFS clone keeps the fixture cheap; the fallback is a plain copy.
try {
  execFileSync("cp", ["-cRP", source, app], { stdio: "ignore" });
} catch {
  execFileSync("cp", ["-RP", source, app], { stdio: "ignore" });
}
// Fresh worktrees do not carry ignored build.json. Generate the ordinary source
// identity while the cloned Git pointer still exists, before bare Astro startup.
execFileSync(process.execPath, [join(app, "scripts/identity.mjs")], {
  cwd: app,
  stdio: "pipe",
});
rmSync(join(app, ".git"), { recursive: true, force: true });
// Daemon locks and generated dev state belong to the original checkout.
rmSync(join(app, ".astro"), { recursive: true, force: true });
rmSync(join(app, ".cloudflare"), { recursive: true, force: true });
for (const f of readdirSync(app))
  if (/^\.(env|dev\.vars)(\.|$)/.test(f)) rmSync(join(app, f), { force: true });
rmSync(join(app, ".wrangler"), { recursive: true, force: true });
rmSync(join(app, "dist"), { recursive: true, force: true });
rmSync(join(app, "output"), { recursive: true, force: true });

const seams = {};
const incidentLab = process.argv.includes("--incident-lab");
const incidentDesk = process.argv.includes("--incident-desk") || incidentLab;
function patch(file, before, after, note) {
  const full = join(app, file);
  const original = readFileSync(full, "utf8");
  const pattern =
    before instanceof RegExp
      ? before
      : new RegExp(before.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if ((original.match(pattern) ?? []).length !== 1)
    throw Error(
      "Reviewed seam changed in " + file + "; re-read it before running.",
    );
  writeFileSync(full, original.replace(pattern, after));
  seams[file + " :: " + note] = {
    note,
    seam: before instanceof RegExp ? before.source : before,
  };
}

patch(
  "astro.config.mjs",
  /,auth:access\(\{[^}]*\}\)/,
  "",
  "Cloudflare Access auth removed; EmDash native passkey auth used instead.",
);
patch(
  "astro.config.mjs",
  "siteUrl:'https://composer.loftwah.com'",
  "siteUrl:'" + origin + "'",
  "Fixture site origin; WebAuthn relying party must match the local host.",
);
patch(
  "src/lib/overview.ts",
  'const origin = "https://composer.loftwah.com";',
  'const origin = "' + origin + '";',
  "Fixture origin guard for the read-only overview; the production guard is unchanged in source.",
);

// Optional consumer of the same isolated native-auth fixture. Apply before the
// dev server starts: EmDash's plugin registry retains its loaded handlers.
if (incidentDesk || process.argv.includes("--plugin-trust")) {
  // A caller may reuse dependencies by symlink. The Cloudflare Vite runner
  // denies admin stylesheet imports outside its fixture root. Clone the already
  // installed tree with APFS instead of installing anything or widening access.
  if (lstatSync(join(app, "node_modules")).isSymbolicLink()) {
    const dependencies = realpathSync(join(app, "node_modules"));
    rmSync(join(app, "node_modules"));
    execFileSync("cp", ["-cR", dependencies, join(app, "node_modules")]);
    seams["local dependency clone"] =
      "APFS clone of the existing installed dependency tree; no install and no outside-root Vite imports.";
  }
}
if (incidentDesk) {
  patch(
    "src/lib/agent-proposals.ts",
    'const origin = "https://composer.loftwah.com";',
    'const origin = "' + origin + '";',
    "Incident Desk proposal origin guard points only to this local fixture.",
  );
  const registered = readFileSync(
    join(app, "src/lib/creator-plugin.ts"),
    "utf8",
  ).includes('path: "/incidents"');
  if (!registered) {
    patch(
      "src/lib/creator-plugin.ts",
      '{ path: "/proposals", label: "Agent proposals", icon: "robot" },',
      '{ path: "/proposals", label: "Agent proposals", icon: "robot" },\n{path:"/incidents",label:"Incident Desk",icon:"warning"},',
      "Register the Incident Desk component in the isolated native plugin.",
    );
    patch(
      "src/plugins/stacks-admin.tsx",
      'import { ProposalsPage } from "./proposals-page";',
      'import { ProposalsPage } from "./proposals-page";\nimport { IncidentsPage } from "./incidents-page";',
      "Import the real Incident Desk component.",
    );
    patch(
      "src/plugins/stacks-admin.tsx",
      '"/proposals": ProposalsPage,',
      '"/proposals": ProposalsPage,\n"/incidents": IncidentsPage,',
      "Use the real Incident Desk component in the native admin map.",
    );
  }
}
if (incidentLab) {
  // Chrome requests this when the first document is an API response.
  writeFileSync(
    join(app, "public/favicon.ico"),
    readFileSync(join(app, "public/brand/favicon-20261022b.ico")),
  );
  seams["local favicon"] = {
    note: "Use the existing icon for the bare API document.",
  };
  const route = readFileSync(
    join(source, "docs/evidence/incident-lab-20261025/canary-route.txt"),
    "utf8",
  );
  mkdirSync(join(app, "src/pages/incident-lab-canary"), { recursive: true });
  writeFileSync(join(app, "src/pages/incident-lab-canary/[...path].ts"), route);
  seams["temporary incident canary"] = {
    sha256: hash(route),
    note: "This route exists only in the owned temporary copy. Its local D1 caption can be removed to reproduce a real 500 and restored manually after owner review. No production route or execution adapter is installed.",
  };
}
if (process.argv.includes("--plugin-trust")) {
  for (const field of [
    "runtime.PUBLIC_ORIGIN",
    "url.origin",
    'ctx.request.headers.get("Origin")',
  ])
    patch(
      "src/lib/plugin-trust.ts",
      field + " !== origin",
      field + ' !== "' + origin + '"',
      "Local request-origin seam only; the selected production-profile metadata stays explicit in the receipt.",
    );
  patch(
    "src/middleware.ts",
    /response\.headers\.set\(["']X-Content-Type-Options["'],\s*["']nosniff["']\);/,
    `response.headers.set('X-Content-Type-Options','nosniff'); response.headers.set('X-Composer-Isolated-Lab',${JSON.stringify(root.split("/").at(-1))});`,
    "The existing native actor helper refuses writes without this exact owned-lab header.",
  );
}

writeFileSync(
  join(app, "lab-entry.ts"),
  "// Isolated local fixture only: supported native EmDash auth, the production\n" +
    "// Cloudflare Access wrapper and every provider binding are absent.\n" +
    "import handler, { PluginBridge } from '@emdash-cms/cloudflare/worker';\n" +
    "export { PluginBridge };\n" +
    "export default handler;\n",
);
// The production cf adapter reconstructs bindings and scheduled triggers
// from the inventory. This disposable lab must use only the local inventory.
writeFileSync(
  join(app, "cloudflare.config.ts"),
  `
import {bindings,defineConfig} from "cf/config";
import {readFileSync} from "node:fs";
const target=JSON.parse(readFileSync(new URL("./wrangler.jsonc",import.meta.url),"utf8"));
export default defineConfig({worker:{
  name:target.name,entrypoint:target.main,
  compatibilityDate:target.compatibility_date,compatibilityFlags:target.compatibility_flags,
  workersDev:false,previewUrls:false,
  env:{
    DB:bindings.d1({name:target.d1_databases[0].database_name,id:target.d1_databases[0].database_id}),
    MEDIA:bindings.r2({name:target.r2_buckets[0].bucket_name}),
    SESSION:bindings.kv({id:target.kv_namespaces[0].id}),
    ASSETS:bindings.assets(),
    PUBLIC_ORIGIN:bindings.text(target.vars.PUBLIC_ORIGIN),
    RESOURCE_ACCOUNT_ID:bindings.text(target.vars.RESOURCE_ACCOUNT_ID),
    RESOURCE_ENVIRONMENT:bindings.text(target.vars.RESOURCE_ENVIRONMENT),
  }
}});
`,
);
const wrangler = JSON.parse(readFileSync(join(app, "wrangler.jsonc"), "utf8"));
wrangler.name = "composer-admin-journey-fixture";
wrangler.main = "./lab-entry.ts";
wrangler.routes = [];
wrangler.workers_dev = false;
wrangler.preview_urls = false;
delete wrangler.services;
delete wrangler.triggers;
delete wrangler.env;
wrangler.vars = {
  PUBLIC_ORIGIN: origin,
  RESOURCE_ACCOUNT_ID: "fictional-lane-a-account",
  RESOURCE_ENVIRONMENT: "production",
};
writeFileSync(
  join(app, "wrangler.jsonc"),
  JSON.stringify(wrangler, null, 2) + "\n",
);
seams.wrangler = {
  note: "Local D1/R2 only; no routes, cron or provider service bindings.",
  vars: wrangler.vars,
};

const port = new URL(origin).port || "80";
const free = await new Promise((yes) => {
  const probe = createServer();
  probe.once("error", () => yes(false));
  probe.listen(Number(port), "127.0.0.1", () => probe.close(() => yes(true)));
});
if (!free)
  throw Error(
    "Port " +
      port +
      " is already in use. Stop that server (astro dev stop) or pass another --origin.",
  );
const dev = spawn(
  process.execPath,
  [
    join(app, "node_modules/astro/bin/astro.mjs"),
    "dev",
    "--host",
    "127.0.0.1",
    "--port",
    port,
  ],
  { cwd: app, stdio: ["ignore", "pipe", "pipe"], env: nativeFixtureEnv() },
);
// Retain only structured fictional canary markers from workerd. Never
// copy raw dev output, requests or exception stacks into the evidence.
const markers = [];
for (const stream of [dev.stdout, dev.stderr]) {
  let tail = "";
  stream.on("data", (chunk) => {
    if (!incidentLab || markers.length >= 48) return;
    const text = tail + chunk.toString("utf8");
    let end = 0;
    for (const match of text.matchAll(
      /OBS01:[a-f0-9]{16}:(?:page|control|data|health):(?:read|failure|ok):[0-9]{1,4}:/g,
    )) {
      if (markers.length >= 48) break;
      markers.push({ marker: match[0], at: Date.now() });
      end = match.index + match[0].length;
    }
    tail = text.slice(end).slice(-64);
    if (end)
      writeFileSync(join(root, "obs-markers.json"), JSON.stringify(markers), {
        mode: 0o600,
      });
  });
}

// The first request compiles the whole Astro app, so each attempt gets a real
// budget instead of cancelling the server's own work.
async function waitFor(url, attempts = 40) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (dev.exitCode || dev.signalCode)
      throw Error(
        "Local Astro startup failed. Check the local fixture configuration.",
      );
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (response.status < 500) return response;
    } catch {}
    await new Promise((yes) => setTimeout(yes, 1000));
  }
  throw Error("The local fixture server did not answer.");
}
await waitFor(origin + "/");
await waitFor(origin + "/_emdash/api/auth/mode");
const entry = await waitFor(origin + "/");

const runner = (file, args) =>
  spawnSync(process.execPath, [join(app, file), ...args], {
    cwd: app,
    // Wrangler repeats the full table after each local migration.
    maxBuffer: 8 * 1024 * 1024,
    encoding: "utf8",
    env: nativeFixtureEnv(),
  });
const migrate = runner("node_modules/wrangler/bin/wrangler.js", [
  "d1",
  "migrations",
  "apply",
  "DB",
  "--local",
  "--persist-to",
  ".cloudflare/state",
  "--config",
  "wrangler.jsonc",
]);
if (migrate.error) throw migrate.error;
if (migrate.status !== 0)
  throw Error(
    "Local D1 migrations failed: " +
      (migrate.stderr || migrate.stdout).slice(-1500),
  );

const databases = readdirSync(
  join(app, ".cloudflare/state/v3/d1/miniflare-D1DatabaseObject"),
)
  .filter((file) => file.endsWith(".sqlite") && file !== "metadata.sqlite")
  .map((file) =>
    join(app, ".cloudflare/state/v3/d1/miniflare-D1DatabaseObject", file),
  );
if (databases.length !== 1)
  throw Error(
    "Expected exactly one local D1 database, found " + databases.length,
  );

const git = (args) =>
  execFileSync("git", args, { cwd: source, encoding: "utf8" }).trim();
const fixture = {
  schema: "composer.admin-journey-fixture/1",
  preparedAt: new Date().toISOString(),
  warning:
    "FICTIONAL LOCAL FIXTURE. Not the owner's draft data, not production, not a deployment.",
  origin,
  app,
  database: databases[0],
  sourceCheckout: source,
  sourceRevision: git(["rev-parse", "HEAD"]),
  sourceDirty: git(["status", "--porcelain"]) !== "",
  renderedEntry: entry.status,
  authentication:
    "EmDash native passkey registration and sign-in with a virtual authenticator. Cloudflare Access is absent in this copy; this is never production proof.",
  seams,
};
writeFileSync(
  join(root, "fixture.json"),
  JSON.stringify(fixture, null, 2) + "\n",
);
dev.unref();
console.log(JSON.stringify(fixture, null, 2));
