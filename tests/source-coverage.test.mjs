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
