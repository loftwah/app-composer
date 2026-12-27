// Run only against the inspected core, with no dependency installation.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const file = resolve(
  process.argv[2],
  "shapes/tiered-pull-fleet/src/tiered-pull-core.ts",
);
assert.equal(
  createHash("sha256").update(readFileSync(file)).digest("hex"),
  "04d917fae03550087dd557b90e4f4b39f5f35386c0d4179c84e02da448921cca",
);
const { createTieredPullCoordinator: create } = await import(
  pathToFileURL(file)
);
const config = {
  concurrency: 1,
  maxBudgetUsd: 1,
  worstCasePerSeatUsd: 0.25,
  maxRetries: 2,
};
const c = create(config);
const job = { agent: "one", payload: "fixture", nowMs: 0 };
assert.equal(c.submit(job).status, "assigned");
assert.equal(c.submit(job).reason, "duplicate-agent");
assert.equal(
  c.handleFailure(job.agent, 0.001, "model_error", 1).action,
  "reassigned",
);
assert.equal(
  c.handleFailure(job.agent, 0.002, "model_error", 2).action,
  "reassigned",
);
const held = c.metrics().reservedUsd;
assert.equal(c.metrics().settledUsd, 0);
assert.equal(
  c.handleFailure(job.agent, 0.008, "model_error", 3).action,
  "failed",
);
assert.equal(c.complete(job.agent, 0.1, 4).reason, "not-running");
assert.equal(c.metrics().settledUsd, 0.008);
assert.equal(c.metrics().reservedUsd, 0);
const active = create(config);
active.submit(job);
active.submit({ ...job, agent: "two" });
const fresh = create(config);
assert.equal(fresh.assignmentOf("one").state, "unknown");
assert.equal(fresh.assignmentOf("two").state, "unknown");
console.log(
  JSON.stringify(
    {
      failedAttemptInputsUsd: [0.001, 0.002, 0.008],
      reservedDuringRetryUsd: held,
      terminalUsd: c.metrics().settledUsd,
      ifIncrementalUsd: 0.011,
      beforeReconstruction: active.metrics(),
      freshInstance: fresh.metrics(),
    },
    null,
    2,
  ),
);
