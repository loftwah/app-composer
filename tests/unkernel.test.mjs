import test from "node:test";
import assert from "node:assert/strict";
import { verify } from "../benchmarks/suites/unkernel-01.mjs";
import records from "../benchmarks/unkernel/observations.json" with { type: "json" };

test("both browser records are required for every claim", () => {
  assert.ok(verify(records).every((r) => r.status === "pass"));
  assert.ok(verify(records.slice(0, 1)).every((r) => r.status === "fail"));
});

for (const [id, change] of [
  ["inputs", (r) => (r.lock = "0".repeat(64))],
  ["build", (r) => (r.afterBad = "")],
  ["worker", (r) => (r.preview[1].route.title = "Unexpected edit")],
]) {
  test(id + " detects a changed observation", () => {
    const edited = structuredClone(records);
    change(edited[1]);
    assert.equal(verify(edited).find((r) => r.id === id).status, "fail");
  });
}
