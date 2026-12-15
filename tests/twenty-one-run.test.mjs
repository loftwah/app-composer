import test from "node:test";
import assert from "node:assert/strict";
import { twentyOnePacks } from "../src/lib/share-experiences.ts";
import {
  readQuestionRun,
  runSchema,
  runFileLimit,
  selectedAnswers,
  twentyOneStart,
  twentyOneAnswersText,
  twentyOnePairs,
  readTwentyOnePromptFile,
} from "../src/lib/twenty-one-questions.ts";

const sample = {
  schema: runSchema,
  current: 20,
  questions: twentyOnePacks.internet.questions,
  answers: twentyOneStart(),
  included: Array(21).fill(true),
};
sample.answers[0] = "Private 🐇";
sample.answers[20] = "Last answer";
sample.included[0] = false;
const read = (data) => readQuestionRun(JSON.stringify(data));

test("every starter preserves position and exclusions without becoming a prompt file", () => {
  for (const pack of Object.values(twentyOnePacks)) {
    const run = { ...sample, questions: pack.questions };
    assert.deepEqual(read(run), run);
    assert.equal(readTwentyOnePromptFile(JSON.stringify(run)).prompts, null);
  }
});

test("an export leaves gaps at excluded answers without losing the original", () => {
  const selected = selectedAnswers(sample.answers, sample.included);
  const pairs = twentyOnePairs(selected);
  assert.deepEqual(
    pairs.map((p) => p.index),
    [20],
  );
  assert.doesNotMatch(twentyOneAnswersText(pairs), /Private/);
  assert.equal(
    selectedAnswers(sample.answers, []).every((x) => !x),
    true,
  );
  assert.equal(sample.answers[0], "Private 🐇");
});

test("reject invalid drafts as a whole, including coercions and extra fields", () => {
  for (const change of [
    { schema: 1 },
    { extra: true },
    { questions: [] },
    { answers: [] },
    { included: null },
    { current: -1 },
    { current: 21 },
    { current: 1.5 },
    { current: "1" },
    { answers: Array(21).fill(1) },
    { answers: Array(21).fill("x".repeat(81)) },
    { questions: Array(21).fill("Repeat") },
    { included: Array(21).fill("false") },
  ])
    assert.equal(read({ ...sample, ...change }), null);
  for (const text of [
    "{",
    "null",
    "[]",
    " ".repeat(runFileLimit) + JSON.stringify(sample),
  ])
    assert.equal(readQuestionRun(text), null);
});
