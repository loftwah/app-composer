import test from "node:test";
import assert from "node:assert/strict";
import { probe, qualify } from "./discovery.mjs";

const root = "/project";
const path = root + "/.agents/skills/review-handoff/SKILL.md";
const name = "review-handoff";
const source = "---\nname: review-handoff\n---\n# Heading";
const expected = [{ path, name, source }];
const skill = { path, name, content: "# Heading", enabled: true, scope: "repo" };
const row = (...entries) => ({ directory: root, entries });

test("a project claim needs one enabled local source", () => {
  for (const [entries, status] of [
    [[skill], "resolved"], [[skill, skill], "ambiguous"],
    [[{ ...skill, enabled: false }], "not-enabled"],
    [[{ ...skill, path: "/home/user/other" }], "different-source"],
    [[{ ...skill, scope: "user" }], "not-enabled"],
  ]) {
    const result = qualify(row(...entries), root, expected, "codex");
    assert.equal(result.results[0].status, status);
    assert.doesNotMatch(JSON.stringify(result), /Heading|project|home/);
  }
  assert.equal(qualify(row(), root, [], "codex").status, "unconfirmed");
});

test("OpenCode must return the requested project and current body", async () => {
  const wrong = await probe(() => ({ ...row(skill), directory: "/home" }), root, expected, "opencode");
  assert.deepEqual(wrong, { status: "wrong-project", attempts: 1 });
  const stale = qualify(row({ ...skill, content: "stale" }), root, expected, "opencode");
  assert.equal(stale.results[0].status, "different-content");
});

test("a cold inventory gets a bounded retry", async () => {
  let reads = 0;
  const check = read => probe(read, root, expected, "opencode", () => {});
  const warm = await check(() => ++reads === 1 ? row() : row(skill));
  assert.equal(warm.status, "resolved");
  assert.equal(warm.attempts, 2);
  const absent = await check(row);
  assert.equal(absent.status, "unconfirmed");
  assert.equal(absent.attempts, 4);
});
