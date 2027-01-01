import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { coverage } from "../scripts/source-coverage.mjs";

test("distinguish omitted browser code, hidden runtime gaps and broken configs", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "source-scope-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd });
  const write = (name, text) => writeFileSync(join(cwd, name), text);
  git("init", "-q");
  mkdirSync(join(cwd, "src"));
  write("src/worker.ts", "export const x = 1");
  write("src/ui.ts", "// @ts-nocheck\n");
  write("src/app.mjs", 'export {x} from "./missing.mjs"');
  write("src/missing.d.mts", "export declare const x: number;");
  write(
    "tsconfig.json",
    '{"compilerOptions":{"strict":true},"include":["src/worker.ts"]}',
  );
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "-qm",
    "fixture",
  );
  const first = coverage(cwd);
  assert.equal(first.dirty, false);
  assert.deepEqual(first.outside, ["src/app.mjs", "src/ui.ts"]);
  assert.deepEqual(first.suppressed, ["src/ui.ts"]);
  assert.deepEqual(first.missingImports, [
    { name: "src/app.mjs", spec: "./missing.mjs" },
  ]);
  write("src/missing.mjs", "export const x = 1");
  write("tsconfig.json", '{"extends":"./missing.json"}');
  const after = coverage(cwd);
  assert.ok(after.dirty && after.configs["tsconfig.json"].errors.length);
  assert.equal(after.outside.length, 3);
  assert.deepEqual(after.missingImports, []);
  assert.throws(() => coverage(join(cwd, "src")), /repository root/);
});

test("report broken JavaScript and lazy imports without executing scripts", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "source-lazy-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd });
  git("init", "-q");
  mkdirSync(join(cwd, "public"));
  writeFileSync(
    join(cwd, "public/browser.js"),
    'throw Error("must never execute"); import("./lazy.mjs"); import(user);',
  );
  writeFileSync(join(cwd, "public/bad.mjs"), "const invalid = ;");
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({
      scripts: { test: "exit 2", build: "  " },
      packageManager: "pnpm@12.31.0",
    }),
  );
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "-qm",
    "Fixture",
  );
  const result = coverage(cwd);
  assert.deepEqual(result.missingImports, [
    { name: "public/browser.js", spec: "./lazy.mjs" },
  ]);
  assert.equal(result.syntaxErrors[0].name, "public/bad.mjs");
  assert(result.tooling.missingScripts.includes("build"));
  assert(!result.tooling.missingScripts.includes("test"));
  assert.equal(result.tooling.trackedLock, false);
});

test("probe distinguishes a suppressed implementation from a checked root without editing either", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "source-probe-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd });
  git("init", "-q");
  mkdirSync(join(cwd, "src"));
  writeFileSync(join(cwd, "src/worker.ts"), "export const x = 1;");
  writeFileSync(
    join(cwd, "src/disabled.mjs"),
    "// @ts-nocheck\nexport const y = 1;",
  );
  writeFileSync(join(cwd, "src/app.js"), "throw Error('never execute');");
  writeFileSync(join(cwd, "src/global.ts"), "const __composerProbe = 3;");
  writeFileSync(
    join(cwd, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        checkJs: true,
        allowJs: true,
        noEmit: true,
        types: [],
      },
    }),
  );
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "-qm",
    "fixture",
  );
  const plain = coverage(cwd);
  assert.equal(plain.configs["tsconfig.json"].probe, undefined);
  const report = coverage(cwd, { probe: true });
  assert.deepEqual(report.configs["tsconfig.json"].probe, {
    detected: 3,
    missed: ["src/disabled.mjs"],
  });
  assert.equal(git("status", "--porcelain").toString(), "");
});

test("the probe accepts either option position and never silently skips an unknown flag", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "source-cli-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd });
  git("init", "-q");
  mkdirSync(join(cwd, "src"));
  writeFileSync(join(cwd, "src/app.ts"), "export const valid = true;");
  writeFileSync(
    join(cwd, "tsconfig.json"),
    '{"compilerOptions":{"strict":true,"types":[]}}',
  );
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "-qm",
    "test",
  );
  const run = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, ["scripts/source-coverage.mjs", ...args], {
        stdio: "pipe",
      }),
    );
  const result = run("--probe", cwd);
  assert.equal(result.configs["tsconfig.json"].probe.detected, 1);
  assert.deepEqual(result, run(cwd, "--probe"));
  assert.throws(() => run(cwd, "--probes"), /Usage/);
});
