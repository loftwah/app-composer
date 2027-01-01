import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execute = promisify(execFile);
async function run(name, ...args) {
  const { stdout, stderr } = await execute(process.execPath, ["scripts/" + name + ".mjs", ...args]);
  process.stdout.write(stdout);
  process.stderr.write(stderr);
}

async function generatedFiles() {
  await run("identity");
  await run("stack-status");
  await run("package-downloads");
}

const pending = [
  "content-source", "creator-source", "enquiry-assets",
  "stack-share-assets", "appearance-skins", "workbench-source", "studio-capabilities",
];
async function checkSources() {
  let name;
  while ((name = pending.shift())) await run(name, "--check");
}

const results = await Promise.allSettled([
  ...["tsconfig.runtime-js.json", "tsconfig.node-js.json"].map(config => execute(process.execPath, [
    fileURLToPath(import.meta.resolve("typescript/bin/tsc")),
    "-p", config,
  ])),
  run("public-ui-assets", "--source-only"),
  generatedFiles(), checkSources(), checkSources(), checkSources(),
]);
for (const result of results) {
  if (result.status === "rejected") {
    console.error(result.reason.stdout, result.reason.message);
    process.exitCode = 1;
  }
}
