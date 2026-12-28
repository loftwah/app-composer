import test from "node:test";
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { designEvidence } from "../src/lib/share-design-comparison.ts";
import { shareDesignReview } from "../src/data/share-design-review.ts";
import comparison from "../docs/design-evidence/surface-design-pilot/clef-2.json" with { type: "json" };

const sha = data => hash("sha256", data);
test("reconstruct all three nine-way questions from the signed-out design review without inference", () => {
  const prior = readFileSync("docs/design-evidence/surface-design-pilot/share-artwork-review.json");
  assert.equal(sha(prior), comparison.rubric);
  const original = JSON.parse(prior).groups.desktop.results[0];
  assert.deepEqual(comparison.state, original.state);
  assert.equal(comparison.state.role, "signed-out visitor");
  assert.deepEqual(Object.keys(comparison.questions), Object.keys(original.questions));
  for (const [id, question] of Object.entries(comparison.questions)) {
    assert.equal(question.instructions, original.questions[id].instructions);
    assert.equal(Object.keys(question.criteria).length, 10);
  }
  const expected = shareDesignReview.options.map(o => [o.id, o.capture.digest]);
  assert.equal(expected.length, 9);
  assert.equal(new Set(expected.map(([,digest]) => digest)).size, 9);
  assert.equal(comparison.runs.length, 3);
  assert.deepEqual(comparison.runs[0].map, expected);
  assert.deepEqual(comparison.runs[1].map, [...expected].reverse());
  assert.equal(new Set(comparison.runs.map(r => r.request)).size, 3);
  for (const run of comparison.runs) {
    assert.deepEqual([...run.map].sort(), [...expected].sort());
    const images = run.map.map(([,digest]) => {
      const image = readFileSync("src/data/decision-art/capture/" + digest + ".webp");
      assert.equal(sha(image), digest);
      return "data:image/webp;base64," + image.toString("base64");
    });
    const {state, questions} = comparison;
    assert.equal(sha(JSON.stringify({model:"clef-2",state,questions,images})), run.request);
    assert.equal(run.status, 200);
    assert.equal(run.response.model, "clef-2");
    assert.equal(run.response.usage.output_tokens, 0);
    assert.ok(run.response.usage.input_tokens <= 65536);
    for (const [key, question] of Object.entries(questions)) {
      assert.ok(Object.hasOwn(question.criteria,run.response.answers[key].choice));
      assert.deepEqual(Object.keys(run.response.answers[key].probabilities).sort(), Object.keys(question.criteria).sort());
    }
  }
});

test("the owner and scoped reader see order-sensitive answers without an implied choice", () => {
  const evidence = designEvidence(shareDesignReview);
  assert.equal(shareDesignReview.recommendation, undefined);
  assert.equal(evidence.status, "inconclusive");
  assert.equal(evidence.reason, "order-dependent");
  assert.equal(evidence.runs.reduce((n, r) => n + r.inputTokens, 0), 30306);
  assert.deepEqual(evidence.runs.map(({ order, answers: [task] }) =>
    [order, task.id, task.position, task.probability, task.confidence]), [
    ["Original", "design-c", 4, 0.4628, 0.168],
    ["Reversed", "design-h", 1, 0.3316, 0.0897],
    ["Shuffled", "design-d", 1, 0.2649, 0.049],
  ]);
  assert.deepEqual(evidence.runs.map(r => r.answers.map(a => a.id)), [
    ["design-c", "design-c", "current", "design-c"],
    ["design-h", "design-h", "current", "design-h"],
    ["design-d", "design-c", "design-b", "design-f"],
  ]);
  assert.equal(designEvidence({ ...shareDesignReview, id: "another-study" }), undefined);
});

test("changed captures, mismatched requests and unusable results suppress the comparison", () => {
  const changed = structuredClone(shareDesignReview);
  changed.options[2].capture.digest = "0".repeat(64);
  assert.equal(designEvidence(changed).status, "unavailable");
  for (const corrupt of [
    r => r.pop(),
    r => r[1] = r[0],
    r => r[1].map.reverse(),
    r => r[1].response.answers.task.choice = "option_10",
    r => r[1].response.answers.task.confidence = NaN,
    r => r[1].response.answers.task.probabilities.option_1 = 1.01,
  ]) {
    const copy = structuredClone(comparison);
    corrupt(copy.runs);
    const result = designEvidence(shareDesignReview, copy);
    assert.equal(result.status, "unavailable");
    assert.equal(result.runs, undefined);
  }
});
