import test from "node:test";
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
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
