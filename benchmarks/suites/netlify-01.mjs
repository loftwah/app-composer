import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import plan from "../netlify/cases.json" with { type: "json" };
import frozen from "../netlify/frozen.json" with { type: "json" };

export const id = "netlify-01";
export const name = "Harbour night comparison protocol";

// This checks a reviewer’s explicit observations. Never infer an observation from a URL or a judge.
export function complete(scenario, record) {
  return (
    record?.authority === true &&
    record?.privacy === true &&
    scenario.required.every(
      (step) => Object.hasOwn(record, step) && record[step] === true,
    )
  );
}
export async function run() {
  const { cases, ...brief } = plan;
  assert.deepEqual(
    cases.map((c) => c.id),
    Object.keys(frozen),
  );
  return cases.map((scenario) => {
    const result = { id: scenario.id.toLowerCase(), name: scenario.outcome };
    try {
      const hash = createHash("sha256")
        .update(JSON.stringify({ brief, scenario }))
        .digest("hex");
      assert.equal(hash, frozen[scenario.id]);
      const keys = ["authority", "privacy", ...scenario.required];
      const proof = Object.fromEntries(keys.map((key) => [key, true]));
      assert(complete(scenario, proof));
      for (const key of keys) {
        assert(!complete(scenario, { ...proof, [key]: false }));
        const partial = { ...proof };
        delete partial[key];
        assert(!complete(scenario, partial));
      }
      return {
        ...result,
        status: "pass",
        detail:
          scenario.outcome +
          " Missing proof blocked in " +
          keys.length +
          " checks.",
      };
    } catch {
      return {
        ...result,
        status: "fail",
        detail:
          "Check the frozen brief and refusal rules before comparing results.",
      };
    }
  });
}
