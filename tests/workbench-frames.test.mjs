import { test } from "node:test";
import assert from "node:assert/strict";
import {
  frameCheckBench,
  initialBench,
  profileBench,
} from "../src/lib/workbench.ts";
import { sampleFrames } from "../src/lib/workbench-frames.ts";

test("frame timing counts stalled seconds and uses the earliest pending input", () => {
  const sample = sampleFrames();
  for (let i = 0; i < 6000; i++) {
    if (i >= 200 && i < 400) continue;
    if (i === 400) {
      sample.input(3500);
      sample.input(3800);
    }
    assert.equal(sample.frame(i * 10), undefined);
  }
  const result = sample.frame(60000);
  assert.deepEqual(result, {
    average: 5800 / 60,
    minimum: 0,
    slow: 2,
    longest: 2010,
    inputs: 1,
    delay: 500,
  });
});

test("a new check has no input and measures from its first callback", () => {
  const sample = sampleFrames();
  for (let i = 0; i < 3000; i++) sample.frame(500 + i * 20);
  assert.deepEqual(sample.frame(60500), {
    average: 50,
    minimum: 50,
    slow: 0,
    longest: 20,
    inputs: 0,
    delay: null,
  });
});

test("the frame check uses both guestbook notes even with unavailable session storage", () => {
  const fresh = profileBench();
  assert.equal(fresh.selected, "demo-radio");
  assert.deepEqual(
    fresh.items.map((note) => note.status),
    ["pending", "approved"],
  );
  for (const read of [
    () => null,
    () => "invalid",
    () => JSON.stringify(initialBench()),
    () => {
      throw new DOMException("Storage denied", "SecurityError");
    },
  ]) {
    assert.deepEqual(frameCheckBench(read), fresh);
  }
  fresh.items[0].caption = "What was the last track?";
  assert.deepEqual(
    frameCheckBench(() => JSON.stringify(fresh)),
    fresh,
  );
});
