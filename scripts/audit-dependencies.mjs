import { promisify } from "node:util";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";

// #804 aliases both former major lines to one reviewed registry artifact.
const replacement = "@seibarra/wwa-picomatch";
const parserHash =
  "2d5a3d847f14fe075ee211424fcc75095a2f1b8b1d721b79f85755b9b34fd8e2";
const executable = process.env.npm_execpath || "pnpm";
const pnpmIsScript = /\.(?:c|m)?js$/.test(executable);
const command = pnpmIsScript ? process.execPath : executable;
const prefix = pnpmIsScript ? [executable] : [];
const run = promisify(execFile);
async function list(...flags) {
  const { stdout } = await run(
    command,
    [
      ...prefix,
      "list",
      "picomatch",
      "--depth",
      "Infinity",
      "--parseable",
      ...flags,
    ],
    { encoding: "utf8" },
  );
  return stdout.trim().split("\n").sort();
}

// Both inventories are read-only. Compare them before any registry request.
const [installed, locked] = await Promise.all([
  list(),
  list("--lockfile-only"),
]);
if (installed.join("\n") !== locked.join("\n")) {
  throw Error("Install the locked dependencies before running the audit.");
}

const directories = installed.filter((directory) =>
  directory.endsWith(sep + join("node_modules", replacement)),
);
if (directories.length !== 1)
  throw Error("Install the reviewed picomatch replacement.");
const [directory] = directories;
const { name, version } = JSON.parse(
  readFileSync(join(directory, "package.json"), "utf8"),
);
const hash = createHash("sha256")
  .update(readFileSync(join(directory, "lib/parse.js")))
  .digest("hex");
if (name !== replacement || version !== "4.0.8" || hash !== parserHash)
  throw Error("Unverified picomatch replacement.");
const verified = realpathSync(directory);
const consumers = new Set();
for (const directory of installed) {
  const require = createRequire(join(directory, "package.json"));
  let resolved;
  try {
    resolved = require.resolve("picomatch");
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    continue;
  }
  if (verified !== dirname(realpathSync(resolved))) {
    throw Error("A dependency resolves to an unverified picomatch copy.");
  }
  consumers.add(
    JSON.parse(readFileSync(join(directory, "package.json"), "utf8")).name,
  );
}
if (!consumers.has("anymatch") || !consumers.has("astro"))
  throw Error("Verify both anymatch and Astro parser paths.");
const audit = spawnSync(
  command,
  [...prefix, "audit", "--audit-level", "low", "--json"],
  {
    encoding: "utf8",
  },
);
if (audit.error) throw audit.error;
if (audit.stderr) process.stderr.write(audit.stderr);
const { advisories, metadata } = JSON.parse(audit.stdout);
const findings = Object.values(advisories);
if (
  Object.values(metadata.vulnerabilities).reduce(
    (total, count) => total + count,
    0,
  ) !== findings.length
) {
  throw Error("Dependency audit report contains an unexpected finding count.");
}
if (audit.status === 0 && findings.length === 0) {
  console.log("Dependency audit found no vulnerabilities.");
} else {
  for (const { github_advisory_id, module_name, severity } of findings) {
    console.error(`${github_advisory_id} ${module_name} (${severity})`);
  }
  throw Error("Dependency audit failed.");
}
