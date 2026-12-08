import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

async function manifest() {
  return JSON.parse(await readFile(path.join(root, "benchmarks/step5-01/manifest.json"), "utf8"));
}

export const id = "STEP5-01";
export const name = "Maestro continuous discovery delivery";

export async function run() {
  const checks = [];
  try {
    const record = await manifest();
    const valid =
      record.id === "STEP5-01" &&
      record.implementation?.model === "Step 5" &&
      record.implementation?.provider === "opencode-go" &&
      record.implementation?.harness === "OpenCode" &&
      /^[0-9a-f]{40}$/.test(record.baseline?.commit ?? "") &&
      record.brief === "benchmarks/step5-01/brief.md" &&
      record.suite === "benchmarks/suites/step5-01.json" &&
      record.economics?.tokenUsage === "unknown" &&
      record.economics?.actualCost === "unknown" &&
      record.economics?.toolCalls === "unknown";
    checks.push({
      id: "experiment-manifest",
      name: "Experiment identity and unknown telemetry are explicit",
      status: valid ? "pass" : "fail",
      detail: valid
        ? `Registered ${record.id} at ${record.baseline.commit} with Step 5 / opencode-go / OpenCode and unknown economics.`
        : "The STEP5-01 manifest no longer matches the registered model, baseline or truthful unknown-telemetry contract.",
    });
  } catch (error) {
    checks.push({
      id: "experiment-manifest",
      name: "Experiment identity and unknown telemetry are explicit",
      status: "blocked",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
  return checks;
}
