import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import data from "../redis-do/observations.json" with { type: "json" };
import { check } from "./_checks.mjs";

export const id = "redis-do-01";
export const name = "Local counters, retries and recovery";
export const run = () => verify(data);
const arms = ["sqlite", "vado", "radish", "valkey"];

export function verify(record) {
  return [
    check("provenance", "Check the engine pins and harness", () => {
      assert.deepEqual(record.pins, {
        radish: "98768e8124ca24ec3f76211daa45290392f6eefa",
        vado: "275f407f6286fe325d6962f79437fd429147b41f",
      });
      assert.equal(
        record.image,
        "valkey/valkey@sha256:082126f460d612af52b7266ca1b20e870a2f03487c680fabd1d6c053f6d2d6b1",
      );
      for (const file of [
        "worker.mjs",
        "run.mjs",
        "workload.mjs",
        "package-lock.json",
      ]) {
        const hash = createHash("sha256")
          .update(readFileSync(new URL("../redis-do/" + file, import.meta.url)))
          .digest("hex");
        assert.equal(record.hashes[file], hash);
      }
      return "Pinned Vado and Radish sources, Valkey container and local harness.";
    }),
    check("matrix", "Recompute latency and throughput from each trial", () => {
      assert.equal(record.rows.length, 160);
      for (const arm of arms) {
        assert.ok(record.cold[arm] > 0);
        for (const count of [1, 10])
          for (const pipeline of [true, false])
            for (const size of [64, 4096])
              for (let run = 1; run <= 5; run++) {
                const row = record.rows.find(
                  (r) =>
                    r.arm === arm &&
                    r.count === count &&
                    r.pipeline === pipeline &&
                    r.size === size &&
                    r.run === run,
                );
                assert.ok(row, "Missing " + arm + " sample");
                assert.equal(row.errors, 0);
                assert.equal(row.samples.length, count);
                assert.ok(
                  row.samples.every((ms) => ms > 0 && ms <= row.elapsed),
                );
                const sorted = row.samples.toSorted((a, b) => a - b);
                assert.deepEqual(
                  row.percentiles,
                  [0.5, 0.95, 0.99].map(
                    (p) => sorted[Math.ceil(count * p) - 1],
                  ),
                );
                assert.equal(
                  row.commandsPerSecond,
                  Math.round((4000 * count) / row.elapsed),
                );
              }
      }
      return "880 warm sequences across 160 trials. First requests counted separately.";
    }),
    check("race", "Check simultaneous requests for the same key", () => {
      for (const arm of arms) {
        const race = record.race[arm];
        assert.deepEqual(race.map(([winner]) => winner).sort(), [
          "OK",
          ...Array(9).fill(null),
        ]);
        assert.deepEqual(
          race.map(([, n]) => n).sort((a, b) => a - b),
          [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        );
      }
      return "One successful reservation and ten distinct increments per engine.";
    }),
    check("restart", "Check acknowledged writes after a clean restart", () => {
      for (const arm of arms) {
        const { before, after } = record.recovery[arm];
        assert.deepEqual(before.verified, [
          "OK",
          1,
          "OK",
          null,
          "OK",
          "short",
          3,
          ["A", "C", "B"],
        ]);
        assert.deepEqual(after.verified, [
          "x".repeat(64),
          null,
          2,
          null,
          ["A", "C", "B"],
        ]);
      }
      return "The value and ranking survived. A duplicate reservation failed and the temporary key expired.";
    }),
  ];
}
