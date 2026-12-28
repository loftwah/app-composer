import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { runFreeClefPair } from "../../scripts/evaluate-composer-priorities.mjs";
const raw = readFileSync(new URL("./observations.json", import.meta.url));
const digest = (value) => createHash("sha256").update(value).digest("hex");
assert.equal(
  digest(raw),
  "a6e42086d136dc49f6c4323b642c105ca2c799f3188dbb8cb286549e84e0a66e",
);
const cases = JSON.parse(raw).observations.map(
  ({ item, marker, counts }, n) => ({
    id: "case" + (n + 1),
    job: item.target.name,
    failedStep: item.step,
    jobMarker: marker,
    assertions: counts.assertionErrors,
    errors: counts.errorAnnotations,
  }),
);
const routes = {
  inspect:
    "Inspect the failed step on this revision before deciding what to change.",
  retry:
    "Treat this as a transient infrastructure failure and only request a rerun.",
  patch: "Enough evidence to identify the faulty code and specify a fix now.",
};
const evidence = {
  assertion:
    "A job-level assertion marker, with no proven attribution to the step.",
  generic: "An error annotation only, without a specific assertion or cause.",
  cause: "A confirmed root cause with the exact offending change.",
};
function makeRequest(order) {
  const entries = order === "reverse" ? [...cases].reverse() : cases;
  const questions = {};
  for (const row of entries) {
    questions[row.id + "-route"] = {
      type: "choice",
      instructions: "Choose the best next action for " + row.id,
      criteria: routes,
    };
    questions[row.id + "-evidence"] = {
      type: "choice",
      instructions: "What evidence is present for " + row.id + "?",
      criteria: evidence,
    };
  }
  return {
    model: "clef-flash",
    state: JSON.stringify({
      task: "Independently triage these two public failed jobs. Only the provided fields are known. Markers cover the entire job.",
      cases: entries,
    }),
    questions,
  };
}
const freeze = {
  source: digest(raw),
  baseline: { case1: ["inspect", "assertion"], case2: ["inspect", "generic"] },
  requests: ["original", "reverse"].map((order) =>
    digest(JSON.stringify(makeRequest(order))),
  ),
};
const archive = JSON.parse(
  readFileSync(new URL("./triage.json", import.meta.url)),
);
assert.deepEqual(freeze, archive.freeze);
if (process.argv.length === 3 && process.argv[2] === "--run-free") {
  const runs = await runFreeClefPair({
    makeRequest,
    readResult({ order, result, startedAt, elapsedMs, payload }) {
      const answers = {};
      for (const [id, q] of Object.entries(payload.questions)) {
        const a = result.answers[id];
        assert.ok(
          a.type === "choice" &&
            Object.hasOwn(q.criteria, a.choice) &&
            Number.isFinite(a.confidence) &&
            a.confidence >= 0 &&
            a.confidence <= 1,
        );
        answers[id] = { choice: a.choice, confidence: a.confidence };
      }
      return {
        order,
        startedAt,
        elapsedMs,
        inputTokens: result.usage.input_tokens,
        outputTokens: result.usage.output_tokens ?? null,
        answers,
      };
    },
  });
  console.log(JSON.stringify({ freeze, runs }, null, 2));
} else console.log(JSON.stringify(freeze, null, 2));
