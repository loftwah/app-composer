// Local, optional experiment. Run in a checkout at the recorded Composer revision.
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { creatorHubEventSpec } from "../../../src/lib/creator-hub-event.mjs";
import { validateSpec } from "../../../src/lib/spec.mjs";

const upstream = "012744c15eb07f7a10788785425b5b7bf869859b";
const checkout = resolve(process.argv[2] || "../woodhouse-new");
const run = mkdtempSync(join(tmpdir(), "event-forks-"));
const retained = resolve(".private", "event-forks");
mkdirSync(retained, { recursive: true, mode: 0o700 });
const output = mkdtempSync(join(retained, "run-"));
console.log("Evidence", output);
const git = (cwd, ...args) =>
  execFileSync("git", ["--no-replace-objects", ...args], {
    cwd,
    env: {
      PATH: process.env.PATH,
      HOME: run,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_NO_LAZY_FETCH: "1",
      GIT_TERMINAL_PROMPT: "0",
      GIT_ALLOW_PROTOCOL: "file",
    },
  });
const baseline = creatorHubEventSpec();
const event = (title) =>
  validateSpec({ ...baseline, config: { ...baseline.config, title } });
const inputs = {
  source: baseline,
  left: event("The pier"),
  right: event("Friday night at the pier"),
};
try {
  // Only the reviewed five files at this exact object are executable here.
  const lab = "lab/artifacts-lifecycle/";
  mkdirSync(join(run, "simulator"));
  for (const name of [
    "report.mjs",
    "workspace.mjs",
    "simulator/compare.mjs",
    "simulator/worker.ts",
    "simulator/wrangler.json",
  ])
    writeFileSync(
      join(run, name),
      git(checkout, "show", upstream + ":" + lab + name),
    );
  git(run, "apply", join(import.meta.dirname, "event.patch"));
  for (const [name, value] of Object.entries(inputs))
    writeFileSync(
      join(run, name + ".json"),
      JSON.stringify(value, null, 2) + "\n",
    );
  const stdout = execFileSync(process.execPath, ["simulator/compare.mjs"], {
    cwd: run,
    env: { PATH: process.env.PATH, HOME: run, EVENT_OUTPUT: output },
    encoding: "utf8",
    timeout: 120000,
  });
  const report = JSON.parse(stdout.trim().split("\n").at(-1));
  assert.equal(report.checks, "passed");
  assert.equal(report.results.length, 4);
  for (const { kind, name, sha, result } of report.results) {
    const bundle = join(output, kind + "-" + name + ".bundle");
    const restored = join(run, kind + "-" + name);
    git(
      run,
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "advice.detachedHead=false",
      "clone",
      "-q",
      bundle,
      restored,
    );
    const read = (...args) =>
      git(restored, ...args)
        .toString()
        .trim();
    assert.equal(read("rev-parse", "HEAD"), result);
    assert.equal(read("rev-parse", "HEAD^"), sha);
    assert.equal(read("diff", "--name-only", sha, result), "event.json");
    const spec = validateSpec(JSON.parse(read("show", "HEAD:event.json")));
    assert.deepEqual(spec, inputs[name]);
    writeFileSync(
      join(output, name + ".json"),
      JSON.stringify(spec, null, 2) + "\n",
    );
  }
  writeFileSync(
    join(output, "receipt.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(report.timings, report.events);
} finally {
  rmSync(run, { recursive: true, force: true });
}
