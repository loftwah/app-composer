import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dashboard, evaluate } from "../labs/tinnitus-care/evaluate.mjs";

test("all fictional paths replay with the intended refusals, visibility and missingness", () => {
  const { rows, states, refusals } = evaluate();
  assert.equal(states, 46);
  assert.equal(refusals, 46 * 17 * 2);
  assert.deepEqual(rows.map((r) => r.denied), [0, 1, 1, 1, 1]);
  assert.deepEqual(rows.filter((r) => r.missing).map((r) => r.scenario), ["missing"]);
});

test("the public synthetic dashboard is an exact reproducible receipt", async () => {
  const receipt = new URL("../docs/tinnitus-lab/synthetic-dashboard.md", import.meta.url);
  assert.equal(await readFile(receipt, "utf8"), dashboard());
});
