import test from "node:test";
import assert from "node:assert/strict";
import { readStudioDiagnostic } from "../src/lib/studio-diagnostic.ts";

const job = {
  schema: "studio.job/1",
  build: "00aa",
  project: "prj_a",
  job: "gen_b",
  revision: "a".repeat(64),
  updatedAt: 1,
  elapsedMs: 0,
  stage: "unknown",
  provider: "example",
  model: null,
  attempt: null,
  estimateMicro: 1000,
  allocatedMicro: 0,
  chargeMicro: null,
  operation: null,
  history: [["created", 1]],
  output: { storage: "record missing" },
};
const read = (x) => readStudioDiagnostic(JSON.stringify(x));
test("local diagnostic projections omit arbitrary inputs and preserve unknown costs", () => {
  assert.deepEqual(
    read({ ...job, prompt: "no", callback: "https://example.org" }),
    job,
  );
  assert.throws(() => read({ ...job, project: "../../private" }));
  assert.throws(() => read({ ...job, output: { storage: "size matches" } }));
  assert.throws(() => read({ ...job, history: Array(6).fill(["created", 1]) }));
  assert.throws(() => read({ ...job, schema: "studio.job/2" }));
  assert.throws(() => read({ ...job, note: "x".repeat(32769) }));
});
test("image receipts include dimensions and hashes without names or metadata", () => {
  const image = {
    schema: "media-studio/image-receipt",
    version: 1,
    source: { sha256: "f".repeat(64) },
    transform: { plan: { sourceWidth: 10, sourceHeight: 10, upscaled: false } },
    output: {
      width: 5,
      height: 5,
      sha256: "a".repeat(64),
      bytes: 90,
      mime: "image/png",
    },
  };
  assert.deepEqual(
    read({
      ...image,
      note: "ignore",
      source: { ...image.source, filename: "private" },
    }),
    image,
  );
  assert.throws(() => read({ ...image, source: { sha256: "malformed" } }));
});

test("render progress only includes recognised steps and a bounded attempt reference", () => {
  const render = { phase: "assembly", plannedMs: 5000 };
  const attemptRef = "ab".repeat(10);
  assert.deepEqual(
    read({ ...job, attemptRef, render: { ...render, title: "private" } }),
    { ...job, attemptRef, render },
  );
  assert.throws(() =>
    read({ ...job, render: { ...render, phase: "complete" } }),
  );
  assert.throws(() => read({ ...job, attemptRef: "private" }));
});
