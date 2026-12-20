import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseLocalBenchmarkResult } from "../../../src/lib/benchmark-local-result.ts";
import { exerciseContract } from "./contract.mjs";
import { score } from "./score.mjs";
import { probeOnce } from "./probe.mjs";

const worker = fileURLToPath(new URL("./trial.mjs", import.meta.url));
const options = { timeout: 15000, encoding: "utf8", maxBuffer: 256000 };
const cwd = fileURLToPath(new URL("../../../", import.meta.url));
const source = execFileSync("git", ["rev-parse", "HEAD"], {
  ...options,
  cwd,
}).trim();
const checks = [];
const run = randomUUID();
const suites = [];
const optIn = process.argv.slice(2);
assert.ok(optIn.length === 0 || (optIn.length === 1 && optIn[0] === "--probe"));
const generatedAt = new Date().toISOString();

for (let n = 1; n <= 3; n++) {
  for (const arm of ["A", "B"]) {
    const tmp = mkdtempSync(join(tmpdir(), "agent-horizon-"));
    const checkpoint = join(tmp, "state.json");
    const begin = performance.now();
    const step = (phase) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          [worker, phase, arm, checkpoint],
          options,
        ),
      );
    try {
      const first = step("start");
      const { pid, rows } = step("resume");
      assert.notEqual(pid, first.pid);
      assert.deepEqual(rows.slice(0, 15), first.rows);
      score(rows, arm);
      const review = arm === "B" ? await exerciseContract(rows, tmp) : null;
      const ms = Math.round(performance.now() - begin);
      const id = arm + "-" + n;
      suites.push({
        id,
        name:
          id +
          " · " +
          (arm === "A" ? "Manual referral" : "Recorded agent proposal"),
        checks: rows.map((row) => ({
          id: "cycle-" + row.cycle,
          name: "Cycle " + row.cycle,
          status: row.outcome === "unsupported" ? "blocked" : "pass",
          detail: row.outcome + " · " + row.detail + " " + JSON.stringify(row),
        })),
      });
      checks.push({
        id,
        name: id + " · verified replay and restart",
        status: "pass",
        detail:
          "Two independent worker processes (" +
          first.pid +
          ", " +
          pid +
          "). " +
          ms +
          " ms. One episode. " +
          (arm === "A" ? "Manual referral only." : "One recorded proposal.") +
          " No external changes. " +
          (review ? JSON.stringify(review) : ""),
      });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
}
if (optIn.length) {
  const receipt = await probeOnce();
  checks.push({
    id: "event",
    name: "Public liveness and local stop",
    status:
      receipt.stopped && receipt.probe?.state === "passed" ? "pass" : "fail",
    detail: JSON.stringify(receipt),
  });
}
checks.unshift({
  id: "scope",
  name: "AGENT-HORIZON-01",
  status: "pass",
  detail:
    run +
    " · Fictional caption lab, isolated fixture OBS-01. A deterministic manual referral compared with B, a replay of the Codex GPT-6 proposal. No inference or spend in this runner. Model and owner time for authorship and hosting costs unknown. No PR, deployment, private data or accepted improvement. Synthetic timestamps in UTC and Australia/Melbourne. Live probe is separate. See https://github.com/loftwah/app-composer/blob/" +
    source +
    "/benchmarks/operations/agent-horizon-01.md",
});
suites.unshift({
  id: "horizon-summary",
  name: "Scope and execution receipts",
  checks,
});
const report = { source, generatedAt, suites };
const { totals } = parseLocalBenchmarkResult(report);
process.stdout.write(JSON.stringify({ ...report, totals }) + "\n");
if (totals.fail) process.exitCode = 1;
