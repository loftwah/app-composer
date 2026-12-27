import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const runs = process.argv
  .slice(2)
  .map((path) => JSON.parse(readFileSync(path, "utf8")));
assert.ok(runs.length, "Pass one or more retest JSON files");
const names = runs[0].names ?? ["reference", "running", "blood"];
const passes = runs[0].passes ?? 12;
for (const run of runs) {
  assert.deepEqual(run.names, runs[0].names);
  assert.equal(run.passes, runs[0].passes);
  assert.equal(run.validationInputSHA256, runs[0].validationInputSHA256);
  assert.deepEqual(run.workloads, runs[0].workloads);
  assert.equal(run.validationSHA256, runs[0].validationSHA256);
  assert.equal(
    run.samples.length,
    2 * names.length * passes * run.workloads.length,
  );
}
const result = [];
for (const mode of ["fresh", "warm"])
  for (const { id } of runs[0].workloads) {
    const row = { mode, workload: id };
    for (const name of names) {
      const values = runs.map((run) => {
        const samples = run.samples.filter(
          (s) => s.name === name && s.job === id && s.mode === mode,
        );
        assert.equal(samples.length, passes);
        assert.equal(new Set(samples.map((s) => s.pass)).size, passes);
        const times = samples.map((s) => s.ms).sort((a, b) => a - b);
        return ((times[passes / 2 - 1] + times[passes / 2]) / 2).toFixed(3);
      });
      row[name] = values.join(" / ");
    }
    result.push(row);
  }
console.table(result);
