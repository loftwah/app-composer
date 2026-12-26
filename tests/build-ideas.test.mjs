import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildIdeas,
  buildIdeaBrief,
  ideaGroups,
} from "../src/lib/build-ideas.ts";
import {
  conceptInputLimit,
  conceptContextBlock,
} from "../src/lib/ready-handoff.ts";
import { presets } from "../src/lib/spec.mjs";

test("source inventory has one reachable brief for every outcome", () => {
  assert.deepEqual(
    buildIdeas.map((x) => x.id),
    Array.from({ length: 45 }, (_, i) => i + 1),
  );
  assert.deepEqual([...new Set(buildIdeas.map((x) => x.group))], ideaGroups);
  for (const item of buildIdeas) {
    assert.ok(item.check && item.services && item.result && item.issue);
    if (item.example) assert.match(item.example, /^\/[a-z]/);
    if (item.preset)
      assert.ok(item.example && Object.hasOwn(presets, item.preset));
    const text = buildIdeaBrief(item, "x".repeat(500));
    assert.ok(text.length <= conceptInputLimit);
    assert.ok(text.includes(item.check) && text.includes(item.result));
  }
});
test("project text remains quoted data in the existing handoff", () => {
  const text = conceptContextBlock(
    buildIdeaBrief(buildIdeas[27], "Westside\n# unrelated\u2028another line"),
  );
  assert.match(text, /> Westside\n> # unrelated\n> another line/);
  assert.match(text, /last seat/);
  assert.doesNotMatch(text, /podcast/);
});

import { ideaTrail } from "../src/lib/idea-trail.ts";
test("a private trail counts explicit choices only while enabled", () => {
  const trail = ideaTrail();
  trail.record("selected", 3);
  assert.equal(trail.report(), null);
  trail.start();
  trail.record("selected", 0);
  trail.record("selected", 28);
  trail.record("selected", 28);
  trail.record("requested-file", 28);
  trail.record("prepared-handoff", 28);
  const result = trail.report();
  assert.deepEqual(result.steps.map(s => s.idea), [null, 28, 28, 28]);
  assert.equal(result.deployment, "unverified");
  assert.equal(result.workersAIUsage, "unknown");
  trail.clear();
  assert.equal(trail.report(), null);
});
