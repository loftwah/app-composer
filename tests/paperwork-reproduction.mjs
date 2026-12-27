// Run explicitly against the checked-out standalone source. No network or deployment.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reproducePaperwork } from "../scripts/init-paperwork.mjs";

const source = process.argv[2];
assert(source, "Supply the absolute path to the reviewed Paperwork checkout");
const root = mkdtempSync(join(tmpdir(), "paperwork-init-"));
try {
  const destination = join(root, "editor");
  const configuration = { version: 1, title: "Demo garden club", intro: "Fictional form", theme: "midnight" };
  const result = reproducePaperwork({source, destination, configuration});
  assert.equal(result.deployed, false);
  const read = file => readFileSync(join(destination, file), "utf8");
  const edge = read("edge/cloudflare.config.ts");
  assert.doesNotMatch(edge, /accountId|domains|loftwah|composer-paperwork/);
  assert.match(edge, /paperwork-unconfigured/);
  assert.equal(existsSync(join(destination, "site.json")), false);
  assert.deepEqual(JSON.parse(read("public/paperwork.json")), configuration);
  assert.throws(() => reproducePaperwork({source, destination, configuration}), /absent/);
  assert.equal(JSON.parse(read("composer-project.json")).source.commit, result.source);
  console.log("Paperwork local reproduction passed", result.source);
} finally {
  rmSync(root, {recursive:true,force:true});
}
