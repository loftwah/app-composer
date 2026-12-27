import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluatePluginReadiness,
  inspectPluginReadiness,
} from "../scripts/plugin-readiness.mjs";

test("installed EmDash and adapter match the local runner proof without enabling installation", () => {
  const production = inspectPluginReadiness(process.cwd(), "production");
  assert.equal(production.state, "not-configured");
  assert.equal(production.installationReady, false);
  const input = {
    emdash: "1.7.0",
    adapter: "1.7.0",
    database: true,
    media: true,
    bridge: true,
    registry: true,
    runner: true,
  };
  assert.equal(evaluatePluginReadiness(input).state, "needs-binding");
  for (const key of ["emdash", "adapter"]) {
    for (const pin of ["1.3.1", "1.8.0", undefined]) {
      assert.equal(
        evaluatePluginReadiness({ ...input, [key]: pin, loader: true }).state,
        "unavailable",
      );
    }
  }
});
