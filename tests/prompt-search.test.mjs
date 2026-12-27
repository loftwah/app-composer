import test from "node:test";
import assert from "node:assert/strict";
import { promptModules } from "../src/lib/prompt-library.ts";
import { promptMatches } from "../src/lib/prompt-search.ts";

test("all job names, ids and browse order stay reachable", () => {
  assert.deepEqual(
    promptMatches(""),
    promptModules.map((job) => job.id),
  );
  for (const job of promptModules)
    for (const query of [job.title, job.id])
      assert.equal(promptMatches(query)[0], job.id, query);
});
test("everyday task descriptions select the relevant prompt first", () => {
  for (const [query, id] of Object.entries({
    "fix a bug": "find-bug",
    "fix broken tests": "fix-checks",
    "build a website": "build",
    "make a game": "build-game",
    "send email": "inbox",
    "contact form": "inbox",
    "speed up": "performance",
    "SLOW SQL": "query-performance",
    "sign in": "sign-in",
    "log in": "sign-in",
    login: "sign-in",
    "sell online": "shopify",
    backup: "maintain",
    colour: "brand",
  }))
    assert.equal(promptMatches(query)[0], id, query);
  assert.deepEqual(promptMatches("madeupword"), []);
  assert.deepEqual(promptMatches("????"), []);
});
