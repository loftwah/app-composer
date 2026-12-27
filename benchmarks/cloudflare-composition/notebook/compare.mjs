// Optional #995 replay against two pre-built throwaway trees. Never use a
// customer project. Requires no app login, provider token, or remote setup.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const input = (name) => readFileSync(join(here, name), "utf8");
const [workshop, vibe] = process.argv.slice(2);
if (!workshop || !vibe)
  throw Error(
    "Supply the two disposable upstream directories from the notebook guide.",
  );
const suite = resolve(workshop, "packages/integration-tests");
const originals = join(suite, "__tests__/workshop-changes.test.ts");
function check(path, digest) {
  const bytes = readFileSync(path);
  if (createHash("sha256").update(bytes).digest("hex") !== digest)
    throw Error("Wrong comparison input: " + path);
  return bytes.toString("utf8");
}
const setup = check(
  originals,
  "2c07dd7cc9c9c3b1406fc674cf9306dde819bb2defa62bbabaa9422e676561d9",
);
check(
  join(vibe, "space/src/space/checkpoint.ts"),
  "62988fe68fed46a57292ee4273fc87630cc3a42c35d43469bbb52eef8298c1b6",
);
const created = [];
function add(path, contents) {
  writeFileSync(path, contents, { flag: "wx" });
  created.push(path);
}
function run(cwd, cmd, ...args) {
  execFileSync(cmd, args, {
    cwd,
    stdio: "inherit",
    timeout: 300000,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      CI: "true",
      WRANGLER_SEND_METRICS: "false",
      NOTEBOOK_BRIEF: join(here, "brief.json"),
    },
  });
}

try {
  add(
    join(suite, "__tests__/notebook-995.test.ts"),
    setup + "\n" + input("workshop.case.ts.txt"),
  );
  add(join(vibe, "space/test/brief.json"), input("brief.json"));
  add(
    join(vibe, "space/test/notebook-995.test.ts"),
    input("checkpoint.case.ts.txt"),
  );
  run(resolve(here, "../../.."), process.execPath, join(here, "check.mjs"));
  run(
    suite,
    "pnpm",
    "exec",
    "vitest",
    "run",
    "__tests__/notebook-995.test.ts",
    "-t",
    "Composer notebook comparison",
  );
  run(
    suite,
    "pnpm",
    "exec",
    "vitest",
    "run",
    "--maxWorkers",
    "1",
    "__tests__/workshop-apply-actions.test.ts",
    "__tests__/workshop-changes.test.ts",
    "-t",
    "stale chat|reverting agent|gadget state survives|rejects what a denial|lost submitAction|approving a chat",
  );
  run(
    vibe,
    "bun",
    "x",
    "--no-install",
    "vitest",
    "run",
    "space/test/notebook-995.test.ts",
  );
} finally {
  for (const path of created) unlinkSync(path);
}
