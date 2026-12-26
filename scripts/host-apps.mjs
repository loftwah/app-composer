// Read committed data only. Use the installed host compiler, never a package
// script, imported build plugin, Worker binding or credential from a candidate.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  compositionPlan,
  discoverWorkspaceApps,
  readManifestFromCommit,
  normalizeSourcePath,
} from "./source-locator.mjs";
import { validateSourcePlan } from "./compose-sources.mjs";
import registry from "../config/host-apps.json" with { type: "json" };

const hash = (data) => createHash("sha256").update(data).digest("hex");
const git = (at, ...args) =>
  execFileSync("git", ["--no-replace-objects", "-C", at, ...args], {
    encoding: "utf8",
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1" },
    maxBuffer: 8 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
function requireMatch(condition, message) {
  if (!condition) throw Error(message);
}
function blob(at, commit, path) {
  const row = git(at, "ls-tree", "-z", commit, "--", path);
  const match = /^100644 blob ([0-9a-f]+)\t([^\0]+)\0$/.exec(row);
  requireMatch(
    match?.[2] === path,
    "Expected a tracked regular file at " + path,
  );
  return git(at, "cat-file", "blob", match[1]);
}
export function checkPackage(app, pkg, m) {
  const version = m.version;
  requireMatch(
    typeof m.name === "string" &&
      m.name.trim() &&
      /^\d+\.\d+\.\d+$/.test(version) &&
      typeof version === "string",
    "Expected a name and release version",
  );
  requireMatch(
    isDeepStrictEqual(pkg, {
      name: "@app-composer/" + app.id,
      version,
      private: true,
      type: "module",
    }),
    "Unexpected workspace package or build script",
  );
  requireMatch(
    isDeepStrictEqual(m, {
      contract: 1,
      id: app.id,
      name: m.name,
      version,
      repository: registry.repository,
      runtime: "cloudflare-worker",
      entry: "App.astro",
      dataVersion: 1,
      routes: [app.route],
      capabilities: [],
      configuration: {},
    }),
    "The host has not approved this route, configuration, capability or resource",
  );
}
function checkRoute(app, read) {
  const path = app.path;
  const route = "src/pages" + app.route + ".astro";
  const specifier = posix.relative(posix.dirname(route), path + "/App.astro");
  requireMatch(
    read(route).trim() ===
      '---\nimport App from "' + specifier + '";\n---\n\n<App />',
    "Review the host route " + app.route,
  );
}

// Only read paths already approved in this checkout. A deployed version may
// predate the current package layout, or be absent in a shallow checkout.
export function releasePackage(workspace, commit, id) {
  requireMatch(/^[a-f0-9]{40}$/.test(commit), "Expected an exact revision");
  const read = (path) => JSON.parse(blob(workspace, commit, path));
  const deployed = read("config/host-apps.json");
  const entries = deployed.apps.filter((app) => app.id === id);
  const approved = registry.apps.find((app) => app.id === id);
  requireMatch(
    approved && deployed.contract === registry.contract &&
      deployed.repository === registry.repository &&
      entries.length === 1 && isDeepStrictEqual(entries[0], approved),
    "Unverified host package",
  );
  const path = approved.path;
  const manifest = read(path + "/app.manifest.json");
  checkPackage(approved, read(path + "/package.json"), manifest);
  checkRoute(approved, (file) => blob(workspace, commit, file));
  blob(workspace, commit, path + "/" + manifest.entry);
  return { path, version: manifest.version };
}

export async function hostApps({
  workspace = process.cwd(),
  commit,
  mixed = false,
  only,
}) {
  requireMatch(
    typeof commit === "string" && /^[a-f0-9]{40}$/.test(commit),
    "Supply an exact commit",
  );
  const origin = git(workspace, "remote", "get-url", "origin")
    .trim()
    .replace(/\.git$/, "")
    .replace(/^git@github\.com:/, "https://github.com/")
    .replace(/^ssh:\/\/git@github\.com\//, "https://github.com/");
  requireMatch(origin === registry.repository, "Check the host repository");
  requireMatch(
    git(workspace, "cat-file", "-t", commit).trim() === "commit",
    "Expected a Git commit",
  );
  const read = (path) => blob(workspace, commit, path);
  requireMatch(
    isDeepStrictEqual(JSON.parse(read("config/host-apps.json")), registry),
    "Check out the matching host registry",
  );
  const roots = discoverWorkspaceApps({
    workspace,
    commit,
    root: registry.root,
  });
  requireMatch(
    isDeepStrictEqual(roots, registry.apps.map((a) => a.path).sort()),
    "Review missing or additional workspace packages",
  );
  const sources = registry.apps.map(({ id, path, url }) => ({
    id,
    path,
    url,
    commit,
    repository: registry.repository,
  }));
  const manifests = new Map();
  if (mixed)
    for (const { id, pin, manifest } of registry.external) {
      const external = JSON.parse(read(pin)),
        text = read(manifest);
      requireMatch(
        external.manifestFile === manifest &&
          external.manifestPath === "app.manifest.json" &&
          external.manifestFileSha256 === hash(text),
        "Review the external pin and manifest",
      );
      sources.push({
        id,
        path: "",
        repository: external.repository,
        commit: external.commit,
        url: external.origin,
      });
      manifests.set(id, JSON.parse(text));
    }
  const plan = validateSourcePlan({
    contract: registry.contract,
    reviewed: registry.reviewed,
    sources,
  });
  requireMatch(
    !only || registry.apps.some((app) => app.id === only),
    "Select an existing host package",
  );
  const modules = [];
  for (const app of registry.apps) {
    const path = normalizeSourcePath(app.path);
    const manifest = readManifestFromCommit({ workspace, commit, path });
    const files = git(workspace, "ls-tree", "--name-only", commit + ":" + path)
      .trim()
      .split("\n");
    requireMatch(
      isDeepStrictEqual(files, [
        "App.astro",
        "app.manifest.json",
        "package.json",
      ]),
      "Review the package file list",
    );
    checkPackage(app, JSON.parse(read(path + "/package.json")), manifest);
    checkRoute(app, read);
    manifests.set(app.id, manifest);
    modules.push({ app, source: read(path + "/App.astro") });
  }
  const summary = compositionPlan(
    plan.sources.map((s) => ({ ...s, manifest: manifests.get(s.id) })),
  );
  // A compiler or shared host change invalidates the comparison, even when
  // neither mini-app file changed. No sibling package is built by --only.
  for (const path of [
    "pnpm-lock.yaml",
    "package.json",
    "pnpm-workspace.yaml",
  ]) {
    requireMatch(
      read(path) ===
        readFileSync(new URL("../" + path, import.meta.url), "utf8"),
      "Use the reviewed root toolchain for " + path,
    );
  }
  const shared = hash(
    git(
      workspace,
      "ls-tree",
      "-z",
      commit,
      "--",
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "astro.config.mjs",
      "tsconfig.json",
      "src/lib",
      "src/browser",
      "src/components",
      "src/styles",
      "src/layouts",
      "public",
      "lib",
    ),
  );
  const compiler = await import(
    createRequire(import.meta.resolve("astro")).resolve("@astrojs/compiler-rs")
  );
  const builds = [];
  for (const { app, source } of modules) {
    if (only && only !== app.id) continue;
    const filename = app.path + "/App.astro";
    const output = await compiler.transform(source, { filename });
    requireMatch(
      output.styleError.length === 0 &&
        !output.diagnostics.some((d) => d.severity === 1) &&
        output.code.length,
      "Cannot compile " + filename,
    );
    const { code, css, scripts } = output;
    builds.push({
      id: app.id,
      filename,
      source: hash(source),
      component: hash(JSON.stringify({ code, css, scripts })),
      shared,
    });
  }
  return {
    plan,
    receipt: { sources: summary, builds, deployed: false, lockWritten: false },
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const args = process.argv.slice(2),
      opts = {};
    let receipt = false;
    while (args.length) {
      const flag = args.shift();
      if (flag === "--commit") opts.commit = args.shift();
      else if (flag === "--only" && args.length) {
        opts.only = args.shift();
        receipt = true;
      } else if (flag === "--mixed") opts.mixed = true;
      else if (flag === "--receipt") receipt = true;
      else throw Error("Use --commit SHA [--mixed] [--receipt] [--only ID]");
    }
    const checked = await hostApps(opts);
    console.log(
      JSON.stringify(receipt ? checked.receipt : checked.plan, null, 2),
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
