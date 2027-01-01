import { test } from "node:test";
import assert from "node:assert/strict";
import data from "../benchmarks/redis-do/observations.json" with { type: "json" };
import { verify } from "../benchmarks/suites/redis-do-01.mjs";

test("the local Redis comparison detects changed receipts", () => {
  assert.deepEqual(
    verify(data).map((c) => c.status),
    Array(4).fill("pass"),
  );
  for (const [id, mutate] of [
    ["provenance", (r) => delete r.hashes["run.mjs"]],
    ["matrix", (r) => (r.rows[1] = r.rows[0])],
    ["matrix", (r) => r.rows[17].percentiles[2]++],
    ["matrix", (r) => r.rows[99].commandsPerSecond++],
    ["race", (r) => (r.race.sqlite[1][1] = r.race.sqlite[0][1])],
    ["restart", (r) => (r.recovery.radish.after.verified[3] = "short")],
    ["restart", (r) => (r.recovery.vado.after.verified[1] = "OK")],
    ["restart", (r) => r.recovery.valkey.after.verified[4].reverse()],
  ]) {
    const changed = structuredClone(data);
    mutate(changed);
    assert.deepEqual(
      verify(changed)
        .filter((c) => c.status === "fail")
        .map((c) => c.id),
      [id],
    );
  }
});
