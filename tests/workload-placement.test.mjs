import test from "node:test";
import assert from "node:assert/strict";
import { examples, placement } from "../src/lib/workload-placement.ts";
for (const [i, answers] of Object.values(examples).entries()) {
  const expected = [
    "Keep and register",
    "Simplify in place",
    "Integrate the public part",
    "Test a Workers migration",
    "Gather evidence",
  ][i];
  test(expected, () => assert.equal(placement(answers)[0], expected));
}
test("A price advantage cannot override controls", () =>
  assert.equal(
    placement(["yes", "no", "yes", "yes", "yes", "yes"])[0],
    "Repair the gap",
  ));
test("Retirement needs a separate decision", () =>
  assert.equal(placement(["no"])[0], "Review retirement"));
test("Incomplete inputs stay unresolved", () =>
  assert.equal(placement(["yes", "yes"])[0], "Gather evidence"));
