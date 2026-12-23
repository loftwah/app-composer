import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const runs = process.argv
  .slice(2)
  .map((path) => JSON.parse(readFileSync(path, "utf8")));
assert.ok(runs.length, "Pass one or more retest JSON files");
for (const run of runs) {
  assert.deepEqual(run.workloads, runs[0].workloads);
  assert.equal(run.validationSHA256, runs[0].validationSHA256);
  assert.equal(run.samples.length, 432);
}
const result = [];
for (const mode of ["fresh", "warm"])
  for (const { id } of runs[0].workloads) {
    const row = { mode, workload: id };
    for (const name of ["reference", "running", "blood"]) {
      const values = runs.map((run) => {
        const samples = run.samples.filter(
          (s) => s.name === name && s.job === id && s.mode === mode,
        );
        assert.equal(samples.length, 12);
        assert.equal(new Set(samples.map((s) => s.pass)).size, 12);
        const times = samples.map((s) => s.ms).sort((a, b) => a - b);
        return ((times[5] + times[6]) / 2).toFixed(3);
      });
      row[name] = values.join(" / ");
    }
    result.push(row);
  }
console.table(result);
