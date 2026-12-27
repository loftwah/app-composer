import { test } from "node:test";
import assert from "node:assert/strict";
import { atlas } from "./atlas.mjs";
test("local records stay in their selected workspace and never supply markup or remote paths", () => {
  const source = {
    workspace: "A",
    access: "private",
    label: "test",
    note: "</script><iframe>",
  };
  const project = {
    workspace: "A",
    access: "private",
    events: [{ id: "a", people: ["Sky"], sources: [source] }],
  };
  assert(!atlas(project, "A").includes(source.note));
  assert.throws(() => atlas(project, "B"));
  source.workspace = "B";
  assert.throws(() => atlas(project, "A"));
  source.workspace = "A";
  for (const path of [
    "../me.jpg",
    "file:///etc/example",
    "https://example.org/demo",
    "unsafe.html",
  ]) {
    source.file = path;
    assert.throws(() => atlas(project, "A"));
  }
});
