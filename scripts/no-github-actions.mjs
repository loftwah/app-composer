import { existsSync, readdirSync } from "node:fs";

const directory = new URL("../.github/workflows/", import.meta.url);
const workflows = existsSync(directory) ? readdirSync(directory) : [];
const actions = workflows.filter((name) => /\.ya?ml$/i.test(name));
if (actions.length) {
  console.error("Composer uses its existing guarded delivery pipeline. Remove GitHub Actions workflows:");
  for (const action of actions.sort()) console.error("  .github/workflows/" + action);
  process.exitCode = 1;
}
