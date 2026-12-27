// Read immutable blobs from a local checkout. Never execute upstream code.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import inventory from "../inventory/email-skills.json" with { type: "json" };
if (!process.argv[2]) throw Error("Pass the path to an email-skills checkout");
const git = (...args) =>
  execFileSync("git", ["--no-replace-objects", ...args], {
    cwd: process.argv[2],
    encoding: "utf8",
  });
assert.equal(git("rev-parse", "HEAD").trim(), inventory.commit);
const tree = git("ls-tree", "-r", inventory.commit).trim().split("\n");
assert.ok(tree.every((line) => /^100(644|755) blob /.test(line)));
const read = (path) => git("cat-file", "blob", inventory.commit + ":" + path);
for (const path of inventory.attribution) assert.ok(read(path).length);
const router = read(inventory.entrypoint);
assert.equal(
  createHash("sha256").update(router).digest("hex"),
  inventory.sha256,
);
const triggers = read("skills/email-mode/evals/triggers.jsonl")
  .trim()
  .split("\n")
  .map(JSON.parse);
assert.equal(triggers.length, inventory.triggerFixtures);
for (const { expect, playbook } of triggers) {
  if (expect !== "trigger") continue;
  assert.match(playbook, /^[a-z-]+$/);
  assert.ok(router.includes("](playbooks/" + playbook + ".md)"));
  assert.ok(read("skills/email-mode/playbooks/" + playbook + ".md").length);
}
console.log(
  JSON.stringify({
    commit: inventory.commit,
    entrypoint: inventory.entrypoint,
    fixtures: triggers.length,
    installed: false,
  }),
);
