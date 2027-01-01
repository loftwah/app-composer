import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync, execFileSync } from "node:child_process";

const archive = readFileSync(process.argv[2]);
assert.equal(
  createHash("sha512").update(archive).digest("base64"),
  "Vt4tUsz1kLFD0Aba3lkCYFqu4UAeEQy5y9v5oock+y+rH0PsykVqc5Q1hWk+snR43690yEsvKQQeLNJDUqiEyQ==",
  "Use the recorded Oyster 0.108.1 archive",
);
function inspect(...args) {
  return execFileSync("tar", args, {
    input: archive,
    maxBuffer: 8 * 1024 * 1024,
    encoding: "utf8",
  });
}
const base = "package/dist/cloudflare-computer/";
const files = inspect("-tzf", "-").split("\n");
const read = (path) => inspect("-xOzf", "-", base + path);
let checked = 0;
for (const line of read("Dockerfile").split("\n")) {
  if (!line.startsWith("COPY ") || line.includes("--from=")) continue;
  for (const name of line.split(/\s+/).slice(1, -1)) {
    if (name.startsWith("--")) continue;
    assert(
      files.some(
        (path) =>
          path === base + name ||
          (name.endsWith("/") && path.startsWith(base + name)),
      ),
      name,
    );
    checked++;
  }
}
assert(checked > 0);
console.log(checked, "COPY inputs present");
const source = read("dist/computerd.cjs");
const start = source.lastIndexOf("\nmain().catch(");
assert(start > 0 && source.includes("async function mountShim("));
const probe = readFileSync(new URL("probe.cjs", import.meta.url), "utf8");
const run = spawnSync(
  "docker",
  [
    "run",
    "--rm",
    "--network",
    "none",
    "--cap-drop",
    "ALL",
    "--pull",
    "never",
    "-i",
    "-v",
    "/lab",
    "node:24-bookworm-slim",
    "node",
    "-",
  ],
  {
    input: source.slice(0, start) + "\n" + probe,
    stdio: ["pipe", "inherit", "inherit"],
  },
);
if (run.error) throw run.error;
assert.equal(run.status, 0);
