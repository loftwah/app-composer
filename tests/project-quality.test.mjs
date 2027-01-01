import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync, execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

test("quality receipt distinguishes skipped, blocked, stale, failed and passed", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "receipt-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd });
  git("init", "-q");
  const commit = (scripts) => {
    writeFileSync(
      join(cwd, "package.json"),
      JSON.stringify({ packageManager: "pnpm@12.9.1", scripts }),
    );
    git("add", "package.json");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=f@example.invalid",
      "commit",
      "-qm",
      "fixture",
    );
  };
  const run = (expected, mode, input) => {
    const p = spawnSync(
      process.execPath,
      [
        resolve("public/downloads/project-quality.mjs"),
        ...(mode ? [mode] : []),
      ],
      {
        cwd,
        input,
        encoding: "utf8",
        env: { ...process.env, PATH: cwd + ":" + process.env.PATH },
      },
    );
    const report = JSON.parse(p.stdout);
    assert.equal(report.status, expected);
    assert.equal(
      p.status,
      expected === "passed with evidence"
        ? 0
        : expected === "not checked"
          ? 2
          : 1,
    );
    return p.stdout;
  };
  commit({});
  run("blocked");
  commit({ check: "local", build: "local" });
  run("not checked");
  const fake = (body) =>
    writeFileSync(
      join(cwd, "pnpm"),
      '#!/bin/sh\nif [ "$1" = --version ]; then echo 12.9.1; exit 0; fi\n' +
        body,
      { mode: 0o700 },
    );
  writeFileSync(join(cwd, ".git/info/exclude"), "pnpm\n");
  fake('echo private; [ "$2" = check ]');
  const failed = run("failed", "--run");
  assert(!failed.includes("private"));
  assert.deepEqual(
    JSON.parse(failed).results.map((x) => x.exit),
    [0, 1],
  );
  run("blocked", "--compare", failed);
  fake("exit 0");
  const pass = run("passed with evidence", "--run");
  run("not checked", "--compare", pass);
  fake("touch local-change");
  run("out of date", "--run");
  rmSync(join(cwd, "local-change"));
  commit({ check: "different", build: "local" });
  run("out of date", "--compare", pass);
  fake("exit 0");
  git("update-index", "--assume-unchanged", "package.json");
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({
      packageManager: "pnpm@12.9.1",
      scripts: { check: "different again", build: "other" },
    }),
  );
  assert.deepEqual(JSON.parse(run("blocked", "--run")).results, []);
  git("update-index", "--no-assume-unchanged", "package.json");
  git("rm", "--cached", "-q", "package.json");
  writeFileSync(join(cwd, ".gitignore"), "package.json\n");
  git("add", ".gitignore");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=f@example.invalid",
    "commit",
    "-qm",
    "ignored manifest",
  );
  assert.deepEqual(JSON.parse(run("blocked", "--run")).results, []);
});
