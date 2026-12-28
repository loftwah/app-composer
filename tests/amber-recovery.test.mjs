import test from "node:test";
import assert from "node:assert/strict";
import { run, verify } from "../benchmarks/suites/amber-01.mjs";
import data from "../benchmarks/amber/observations.json" with { type: "json" };
test("local recovery evidence passes the recorded comparison", () => {
  assert.deepEqual(
    run().filter((r) => r.status !== "pass"),
    [],
  );
});
for (const [title, tamper] of [
  ["missing seed", (d) => (d.rows[0].seed = 2)],
  ["changed source", (d) => (d.worker = "other")],
  ["lost approval", (d) => (d.rows[0].match = false)],
  [
    "revoked write",
    (d) => d.rows.find((r) => r.scenario === "revoked").effects++,
  ],
  [
    "false negative control",
    (d) =>
      d.rows.find((r) => r.scenario === "afterEffect" && r.lane === "replay")
        .effects--,
  ],
  [
    "invented snapshot",
    (d) => (d.rows.find((r) => r.lane === "explicit").snapshot = 12),
  ],
]) {
  test("rejects " + title, () => {
    const copy = structuredClone(data);
    tamper(copy);
    assert.ok(verify(copy).some((r) => r.status === "fail"));
  });
}
