import assert from "node:assert/strict";
import { check } from "./_checks.mjs";
import { compare, decisionRuns } from "../audience/analyse.mjs";

export const id = "ssr-01";
export const name = "Can a quiz ranking survive a second try?";
export function run() {
  return [
    check(
      "coverage",
      "Separate complete replies from replies cut short",
      () => {
        const report = compare();
        assert.equal(report.local.cells, 160);
        assert.equal(report.base, 120);
        assert.equal(report.complete, 99);
        assert.equal(report.truncated, 21);
        return "99 of 120 main replies finished within 36 tokens. Another 40 trials tested changes in wording and context.";
      },
    ),
    check(
      "control",
      "Check whether the deliberately awkward quiz came first",
      () => {
        const { methods } = compare();
        for (const key of ["directP", "SSR", "first", "second"])
          assert.deepEqual(
            methods[key].repeats.map((x) => x.winner),
            ["A", "A"],
          );
        assert.deepEqual(
          methods.SSR.finishedOnly.map((r) => r.winner),
          ["A", "A"],
        );
        assert.deepEqual(
          methods.judgeP.repeats.map((x) => x.winner),
          ["B", "D"],
        );
        assert.equal(methods.SSR.controls.anonymous.winner, "C");
        return "Direct ratings and both sets of reference sentences put A first twice. The second model switched from B to D.";
      },
    ),
    check(
      "order",
      "Reverse the options and compare the same four questions",
      () => {
        const rows = decisionRuns();
        assert.deepEqual(
          rows.map((x) => x.preference),
          ["B", "C", "C", "C", "B", "B", "C", "C"],
        );
        assert.equal(
          rows.reduce((n, r) => n + r.tokens, 0),
          18800,
        );
        return "Clef-flash switched from B to C on the cards. Both models chose C when given just the reactions.";
      },
    ),
    check(
      "decision",
      "Keep the failed controls separate from customer evidence",
      () => {
        const report = compare();
        assert(report.failures.includes("SSR puts weak control first"));
        assert(report.complete / report.base < 0.9);
        for (const key of [
          "humanPreferences",
          "behaviour",
          "conversions",
          "purchases",
          "costPerUsefulDecision",
        ])
          assert.equal(report[key], null);
        return "Reject automatic ranking. No human comparison. A passing replay confirms the failure was reproduced.";
      },
    ),
  ];
}
