import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStatus } from "../src/lib/explorer-status.ts";
import { STACK_THEMES, themeTokens } from "../src/lib/stack-theme.ts";
import { readTutorialProgress } from "../src/lib/tutorial-progress.ts";

test("only an actual write clears the standing storage warning", () => {
  const note = {},
    message = {};
  const view = createSaveStatus(note, message);
  view.refused();
  view.action("Tried again.", { saved: false });
  assert.equal(note.hidden, false);
  assert.match(message.textContent, /Nothing was saved/);
  view.saved();
  assert.equal(note.hidden, true);
  assert.equal(note.textContent, "");
});
test("only configured theme titles select a palette", () => {
  assert.equal(themeTokens("daylight"), STACK_THEMES.daylight);
  for (const name of [
    "missing",
    "constructor",
    "toString",
    "__proto__",
    null,
    ["daylight"],
  ])
    assert.equal(themeTokens(name), STACK_THEMES.midnight);
});
test("tutorial notes accept known observations once", () => {
  const original = { version: 1, checked: ["title"], lesson: "hello" };
  const read = (diff) =>
    readTutorialProgress(
      JSON.stringify({ ...original, ...diff }),
      ["title", "intro"],
      ["hello"],
    );
  assert.deepEqual(read({}), original);
  for (const change of [
    { lesson: [] },
    { checked: ["title", "title"] },
    { checked: [1] },
    { checked: ["other"] },
    { verified: true },
  ])
    assert.equal(read(change), null);
});
