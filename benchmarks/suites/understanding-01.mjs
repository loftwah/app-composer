import { resolve } from "node:path";
import { run as runTests } from "node:test";

export const id = "understanding-01";
export const name = "Project understanding fixture replay";

const checks = [
  {
    id: "owner-direction-and-scope",
    file: "decision-feedback",
    test: "native and scoped priorities return the exact serving build and recent pinned delivery",
    detail: "The route and scoped tool read the same serving source and operative direction. A later note leaves the direction intact, and another owner cannot read the first owner's delivery context.",
  },
  {
    id: "branch-and-deployment-diverge",
    file: "command-centre",
    test: "a live revision that differs from the default branch is a mismatch, not a pass",
    detail: "The deployed revision and default branch stay distinct when the two sources disagree.",
  },
  {
    id: "exact-receipt-and-stage",
    file: "command-centre",
    test: "the exact live release receipt excludes unrelated and untrusted issue comments",
    detail: "The exact release receipt rejects indirect or untrusted source claims and distinguishes deployment from live verification.",
  },
  {
    id: "unknown-source-preserved",
    file: "decision-feedback",
    test: "a GitHub rate limit preserves the owner priorities view with unknown sources",
    detail: "An unavailable GitHub source stays unknown while the owner priorities view remains available.",
  },
  {
    id: "inbox-review-preserves-history",
    file: "owner-feedback",
    test: "weekly review capture is immutable and acknowledged independently of its threads",
    detail: "An acknowledged weekly review still holds its captured source, thread and revision after later work. A different owner cannot read or acknowledge it.",
  },
];

export async function run({ root = process.cwd(), signal } = {}) {
  const files = [...new Set(checks.map(({ file }) => resolve(root, `tests/${file}.test.mjs`)))];
  const outcomes = new Map();
  for await (const { type, data } of runTests({ files, testNamePatterns: checks.map((check) => check.test), signal })) {
    if (type === "test:pass" || type === "test:fail") {
      outcomes.set(data.name, type === "test:pass" && !data.skip && !data.todo);
    }
  }
  return checks.map(({ id, test, detail }) => {
    const passed = outcomes.get(test) === true;
    return {
      id,
      name: test,
      status: passed ? "pass" : "fail",
      detail: passed ? detail : "The exact fixture did not pass.",
    };
  });
}
