import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { hostApps, releasePackage } from "../scripts/host-apps.mjs";
import { composeSources } from "../scripts/compose-sources.mjs";
import registry from "../config/host-apps.json" with { type: "json" };

function fixture(ctx) {
  const workspace = mkdtempSync(join(tmpdir(), "native-entries-"));
  ctx.after(() => rmSync(workspace, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync("git", ["-C", workspace, ...args], {
      encoding: "utf8",
    }).trim();
  git("init", "-q", "--initial-branch=main");
  git("remote", "add", "origin", registry.repository);
  for (const path of [
    "config/host-apps.json",
    registry.root,
    ...registry.apps.map((app) => "src/pages" + app.route + ".astro"),
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "lib/dock-drop",
  ]) {
    mkdirSync(dirname(join(workspace, path)), { recursive: true });
    cpSync(new URL("../" + path, import.meta.url), join(workspace, path), {
      recursive: true,
    });
  }
  function commit() {
    git("add", ".");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "Package revision",
    );
    return git("rev-parse", "HEAD");
  }
  const first = commit();
  const check = (value = first, options = {}) =>
    hostApps({ workspace, commit: value, ...options });
  return { workspace, commit, first, git, check };
}

test("mixed and default checks use the shared composition contract and scoped compiler", async (ctx) => {
  const { check, first, workspace } = fixture(ctx);
  const base = await check();
  assert.deepEqual(base, await check());
  assert.deepEqual(
    base.plan.sources.map((x) => x.id),
    ["spin", "top-nine"],
  );
  const mixed = await check(first, { mixed: true, only: "top-nine" });
  assert.equal(mixed.receipt.sources.length, 3);
  assert.equal(mixed.plan.sources.at(-1).path, "");
  assert.deepEqual(mixed.receipt.builds, [base.receipt.builds[1]]);
  writeFileSync(
    join(workspace, "composition.sources.json"),
    JSON.stringify(base.plan),
  );
  const result = composeSources({
    workspace,
    locals: { spin: workspace, "top-nine": workspace },
  });
  assert.deepEqual(result.sources, base.receipt.sources);
  assert.equal(result.lockWritten, false);
  await assert.rejects(check("main"), /exact commit/);
  await assert.rejects(check(first, { only: "unknown" }), /existing host/);
});
test("one changed package leaves its neighbour alone and a shared change affects both", async (ctx) => {
  const { check, commit, first, workspace } = fixture(ctx);
  const { receipt: a } = await check();
  const entry = join(workspace, "src/miniapps/spin/App.astro");
  writeFileSync(
    entry,
    readFileSync(entry, "utf8") + "\n<p>Local fixture</p>\n",
  );
  const { receipt: b } = await check(commit());
  assert.notEqual(a.builds[0].component, b.builds[0].component);
  assert.deepEqual(a.builds[1], b.builds[1]);
  writeFileSync(join(workspace, "tsconfig.json"), "{}");
  const { receipt: c } = await check(commit());
  assert(c.builds.every((build, i) => build.shared !== b.builds[i].shared));
  assert.deepEqual((await check(first)).receipt, a);
});
test("reject a changed route, sibling binding, application authority, script or alias before compiling", async (ctx) => {
  const { check, commit, first, workspace, git } = fixture(ctx);
  const path = join(workspace, "src/miniapps/spin");
  for (const [file, change, expected] of [
    ["app.manifest.json", { routes: ["/top-nine"] }, /route/],
    ["app.manifest.json", { capabilities: ["items:read"] }, /capability/],
    [
      "app.manifest.json",
      { bindings: [{ name: "DB", service: "top-nine" }] },
      /resource/,
    ],
    ["app.manifest.json", { secrets: ["SIBLING_KEY"] }, /resource/],
    ["app.manifest.json", { dataVersion: 2 }, /Incompatible/],
    ["package.json", { scripts: { build: "exit 1" } }, /build script/],
    ["package.json", { dependencies: { other: "workspace:*" } }, /package/],
  ]) {
    git("restore", "--source=" + first, "--", "src/miniapps");
    const target = join(path, file);
    writeFileSync(
      target,
      JSON.stringify({ ...JSON.parse(readFileSync(target)), ...change }),
    );
    await assert.rejects(check(commit()), expected);
  }
  git("restore", "--source=" + first, "--", "src/miniapps");
  rmSync(join(path, "App.astro"));
  symlinkSync("../top-nine/App.astro", join(path, "App.astro"));
  await assert.rejects(check(commit()), /regular file/);
  git("restore", "--source=" + first, "--", "src/miniapps");
  writeFileSync(join(workspace, "pnpm-workspace.yaml"), "packages: [bad]\n");
  await assert.rejects(check(commit()), /root toolchain/);
});

test("served packages follow the observed commit and its actual route", (ctx) => {
  const { workspace, first, commit } = fixture(ctx);
  writeFileSync(join(workspace, "src/pages/spin.astro"), "changed route");
  const changed = commit();
  assert.equal(releasePackage(workspace, first, "spin").path, "src/miniapps/spin");
  assert.throws(() => releasePackage(workspace, changed, "spin"), /host route/);
  assert.equal(releasePackage(workspace, changed, "top-nine").path, "src/miniapps/top-nine");
  assert.throws(() => releasePackage(workspace, "HEAD", "spin"), /exact revision/);
  assert.throws(() => releasePackage(workspace, first, "unknown"), /Unverified/);
});
