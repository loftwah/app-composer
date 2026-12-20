import assert from "node:assert/strict";
import { check } from "./_checks.mjs";
import trial from "../operations/scout/runs.json" with { type: "json" };
import receipt from "../operations/scout/hosting.json" with { type: "json" };

export const id = "scout-04";
export const name = "Scout hosting decision";

export function run() {
  return [
    check("local", "Match the guide, tool revision and two local checks", () => {
      const { baseline } = trial.reports;
      assert.equal(receipt.upstream, trial.scout);
      assert.equal(receipt.target, baseline.url);
      assert.deepEqual(baseline.layers.map(layer => [layer.id, layer.status, layer.findingsCount]), [
        ["ui:matrix", "ok", 0],
        ["a11y:wcag", "ok", 0],
      ]);
      assert.equal(baseline.findings.length, 1);
      assert.equal(baseline.findings[0].id, "f_755057d5");
      return `The local run took ${baseline.wallSeconds} seconds. A separate warning concerned links in a closed menu.`;
    }),
    check("bindings", "Compare the five live connections with the recorded project configuration", () => {
      const { composer } = receipt;
      assert.equal(composer.trafficPercent, 100);
      assert.equal(composer.browserBindings, 0);
      assert.deepEqual(composer.services, composer.configuredServices);
      assert.equal(composer.services.length, 5);
      assert(composer.services.every(binding => /GUESTBOOK|SHOWCASE/.test(binding)));
      assert.equal(composer.rpc, "unsupported");
      return "All five connections served Guestbook or Showcase. None reached Scout.";
    }),
    check("usage", "Distinguish the public health response from a hosted scan", () => {
      assert.equal(receipt.publicHealth.scan, "not-run");
      assert.deepEqual(receipt.usage, {
        hostedScans: 0, browserSessions: 0, r2Reads: 0, r2Writes: 0, workersAiCalls: 0,
      });
      assert.equal(receipt.recommendation, "defer");
      return "No scan ran in Cloudflare. Browser usage and retained report bytes were both zero.";
    }),
  ];
}
