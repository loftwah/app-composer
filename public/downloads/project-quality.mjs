// From the root of a trusted pnpm checkout. Default mode runs no package scripts.
// --run executes arbitrary project code. Inspect the checkout and scripts first.
import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
const steps = ["check", "build"];
const mode = process.argv.slice(2);
/** @param {...string} args */
const git = (...args) => {
  const result = spawnSync("git", ["-c", "core.fsmonitor=false", ...args], {
    encoding: "utf8",
  });
  if (result.status !== 0) throw Error();
  return result.stdout.trim();
};
const source = () => {
  if (git("rev-parse", "--show-prefix")) throw Error();
  const revision = git("rev-parse", "--verify", "HEAD");
  const dirty = Boolean(
    git("status", "--porcelain", "--untracked-files=normal"),
  );
  if (dirty) return { revision, dirty, manifest: "" };
  if (!lstatSync("package.json").isFile()) throw Error();
  const manifest = readFileSync("package.json", "utf8");
  if (git("show", revision + ":package.json") !== manifest.trim())
    throw Error();
  return { revision, dirty, manifest };
};
/** @type {string | null} */
let revision = null;
/** @type {{step: string, exit: number | null}[]} */
const results = [];
/**
 * @param {"passed with evidence" | "not checked" | "blocked" | "failed" | "out of date"} status
 * @param {string} next
 */
function report(status, next) {
  console.log(
    JSON.stringify(
      { recipe: "composer.pnpm/1", revision, status, results, next },
      null,
      2,
    ),
  );
  process.exitCode =
    status === "passed with evidence" ? 0 : status === "not checked" ? 2 : 1;
}
function main() {
  if (
    mode.length > 1 ||
    (mode.length && !["--run", "--compare"].includes(mode[0]))
  )
    return report(
      "blocked",
      "Use no arguments, --run or --compare with a previous report on standard input.",
    );
  const current = source();
  revision = current.revision;
  if (current.dirty)
    return report(
      "out of date",
      "Preserve local edits. Check a clean commit in a separate checkout.",
    );
  if (mode[0] === "--compare") {
    const last = JSON.parse(readFileSync(0, "utf8"));
    if (
      last.recipe !== "composer.pnpm/1" ||
      last.status !== "passed with evidence" ||
      !Array.isArray(last.results) ||
      last.results.length !== steps.length ||
      !steps.every(
        (step, i) =>
          last.results[i].step === step && last.results[i].exit === 0,
      )
    )
      return report("blocked", "Supply a previous successful local report.");
    if (last.revision !== revision)
      return report(
        "out of date",
        "The commit changed. Review the changes and rerun the checks.",
      );
    return report(
      "not checked",
      "The commit matches the supplied report. This comparison did not rerun checks or verify its origin.",
    );
  }
  const pkg = JSON.parse(current.manifest);
  if (
    typeof pkg?.packageManager !== "string" ||
    !/^pnpm@\d+\.\d+\.\d+$/.test(pkg.packageManager)
  )
    return report(
      "blocked",
      "Review the project toolchain. This recipe needs an exact pnpm version.",
    );
  for (const step of steps)
    if (typeof pkg.scripts?.[step] !== "string" || !pkg.scripts[step].trim())
      return report(
        "blocked",
        "Ask the maintainer how to run " +
          step +
          " locally before adding a script.",
      );
  if (!mode.length)
    return report(
      "not checked",
      "Review pnpm check and pnpm build, including hooks and configuration. Only use --run for trusted local checks with prepared dependencies.",
    );
  const version = spawnSync("pnpm", ["--version"], { encoding: "utf8" });
  if (
    version.status !== 0 ||
    "pnpm@" + version.stdout.trim() !== pkg.packageManager
  )
    return report(
      "blocked",
      "Select the pinned pnpm version and prepare dependencies from the frozen lockfile.",
    );
  for (const step of steps) {
    const run = spawnSync("pnpm", ["run", step], { stdio: ["ignore", 2, 2] });
    results.push({ step, exit: run.status });
    const after = source();
    if (after.dirty || after.revision !== revision)
      return report(
        "out of date",
        "Source changed during " +
          step +
          ". Preserve the changes and rerun on a clean commit.",
      );
    if (run.status === null)
      return report(
        "blocked",
        "Check the local runner and retry " +
          step +
          " after resolving the interruption.",
      );
    if (run.status !== 0)
      return report(
        "failed",
        "Inspect the first error from pnpm " +
          step +
          " locally. Fix the cause and repeat both checks.",
      );
  }
  report(
    "passed with evidence",
    "Both commands exited cleanly. Exercise the running project, including one failure and recovery. Deployment remains unverified.",
  );
}
try {
  main();
} catch {
  report(
    "blocked",
    "Check the Git root, committed source, package.json and any supplied JSON. Keep logs private.",
  );
}
