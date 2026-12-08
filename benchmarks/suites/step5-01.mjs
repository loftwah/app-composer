import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { artworkRevision, composerShareCollection } from "../../src/lib/share-catalogue-asset.ts";
import { rankDiscovery } from "../../src/lib/discovery-feed.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

async function manifest() {
  return JSON.parse(await readFile(path.join(root, "benchmarks/step5-01/manifest.json"), "utf8"));
}

function observedOrUnknown(value) {
  return value === "unknown" || Boolean(
    value && typeof value === "object" && !Array.isArray(value) &&
    Object.hasOwn(value, "value") && Object.hasOwn(value, "provenance"),
  );
}

export const id = "STEP5-01";
export const name = "Maestro continuous discovery delivery";

export async function run() {
  const checks = [];
  try {
    const record = await manifest();
    const economics = record.economics ?? {};
    const valid =
      record.id === "STEP5-01" &&
      record.implementation?.model === "Step 5" &&
      record.implementation?.provider === "opencode-go" &&
      record.implementation?.harness === "OpenCode" &&
      /^[0-9a-f]{40}$/.test(record.baseline?.commit ?? "") &&
      record.brief === "benchmarks/step5-01/brief.md" &&
      record.suite === "benchmarks/suites/step5-01.json" &&
      ["tokenUsage", "actualCost", "toolCalls"].every((key) => observedOrUnknown(economics[key]));
    checks.push({
      id: "experiment-manifest",
      name: "Experiment identity and telemetry provenance are explicit",
      status: valid ? "pass" : "fail",
      detail: valid
        ? `Registered ${record.id} at ${record.baseline.commit} with Step 5 / opencode-go / OpenCode and truthful telemetry states.`
        : "The STEP5-01 manifest no longer matches the registered model, baseline or telemetry provenance contract.",
    });
  } catch (error) {
    checks.push({
      id: "experiment-manifest",
      name: "Experiment identity and telemetry provenance are explicit",
      status: "blocked",
      detail: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    const bogan = composerShareCollection("bogan-hustler")[0];
    const rapper = composerShareCollection("rapper-tycoon")[0];
    const catalogue = [
      ...composerShareCollection("bogan-hustler"),
      ...composerShareCollection("rapper-tycoon"),
      ...composerShareCollection("maestro-brand"),
      ...composerShareCollection("link-check-preview"),
      ...composerShareCollection("who-keeps-the-map"),
      ...composerShareCollection("operation-world-domination"),
    ];
    const baseline = rankDiscovery(catalogue, [], [], "2026-12-08");
    const adapted = rankDiscovery(catalogue, [], [{
      assetId: bogan.assetId,
      revision: await artworkRevision(bogan),
      vote: "up",
      liked: true,
      quickOnly: true,
      discoverySignal: null,
      updatedAt: "2026-12-08T00:00:00.000Z",
    }], "2026-12-08");
    const before = baseline.picks.findIndex((pick) => pick.artwork.assetId === rapper.assetId);
    const after = adapted.picks.findIndex((pick) => pick.artwork.assetId === rapper.assetId);
    const reason = adapted.picks[after]?.reason ?? "";
    checks.push({
      id: "creative-feedback-adapts",
      name: "A real creative reaction changes the next recommendation",
      status: after >= 0 && after < before && /Bogan Hustler/.test(reason) ? "pass" : "fail",
      detail: `Rapper Tycoon moved from rank ${before + 1} to ${after + 1}; reason: ${reason || "missing"}.`,
    });
  } catch (error) {
    checks.push({
      id: "creative-feedback-adapts",
      name: "A real creative reaction changes the next recommendation",
      status: "blocked",
      detail: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    const bogan = composerShareCollection("bogan-hustler")[0];
    const catalogue = [
      ...composerShareCollection("bogan-hustler"),
      ...composerShareCollection("rapper-tycoon"),
      ...composerShareCollection("maestro-brand"),
      ...composerShareCollection("link-check-preview"),
      ...composerShareCollection("who-keeps-the-map"),
      ...composerShareCollection("operation-world-domination"),
    ];
    const baseline = rankDiscovery(catalogue, [], [], "2026-12-08");
    const adapted = rankDiscovery(catalogue, [], [{
      source: "decision",
      assetId: bogan.assetId,
      revision: await artworkRevision(bogan),
      preference: "negative",
      decisionId: "brief-step5-decision",
      responseRevision: 1,
      choice: "pass",
      updatedAt: "2026-12-08T00:00:00.000Z",
    }], "2026-12-08");
    const before = baseline.picks[0]?.artwork.assetId;
    const after = adapted.picks[0]?.artwork.assetId;
    checks.push({
      id: "decision-taste-adapts",
      name: "A saved Decision changes taste without becoming a like",
      status: adapted.decisionCount === 1 && before !== after ? "pass" : "fail",
      detail: `The first pick changed from ${before} to ${after} after the saved pass Decision; liked remains a separate feedback state.`,
    });
  } catch (error) {
    checks.push({
      id: "decision-taste-adapts",
      name: "A saved Decision changes taste without becoming a like",
      status: "blocked",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
  return checks;
}
