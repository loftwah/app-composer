import test from "node:test";
import assert from "node:assert/strict";
import { checkPair } from "../src/lib/init-pair-targets.mjs";
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
function target(app, id) {
  const publicOrigin = "https://" + app + ".studio.test";
  return {
    version: 1,
    app,
    accountId: "f".repeat(32),
    repository: "https://github.com/fixture/" + app,
    worker: "station-" + app,
    composerOrigin: "https://composer.studio.test",
    publicOrigin,
    database: {
      name: app + "-data",
      id: "10000000-aaaa-4000-b111-00000000000" + id,
    },
  };
}
const a = { ...target("guestbook", 1), bucket: "station-media" };
const b = {
  ...target("showcase", 2),
  provider: { worker: a.worker, publicOrigin: a.publicOrigin },
};
test("either order is valid and a pair can only report local agreement", () => {
  assert.deepEqual(checkPair([a, b]), checkPair([b, a]));
  assert.equal(checkPair([a, b]).ok, true);
});
test("two plausible single-app files still need shared identity and separate state", () => {
  for (const change of [
    { worker: a.worker },
    { publicOrigin: a.publicOrigin },
    { repository: a.repository.toUpperCase() },
    { composerOrigin: a.publicOrigin },
    { accountId: "0".repeat(32) },
    { database: a.database },
    { database: { ...b.database, id: a.database.id } },
    { provider: { ...b.provider, worker: "another-book" } },
    { provider: null },
    { publicOrigin: "https://showcase.loftwah.com" },
    { publicOrigin: "https://example.test/@person" },
    { token: "private-value" },
  ]) {
    const result = checkPair([a, { ...b, ...change }]);
    assert.equal(result.ok, false);
    assert(!JSON.stringify(result).includes("private-value"));
  }
  for (const pair of [null, [], [null, b], [a, a], [b, b], [a, b, {}]])
    assert.equal(checkPair(pair).ok, false);
});
test("the agent can repeat the same comparison without printing private input", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "target-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = [join(dir, "a"), join(dir, "b")];
  writeFileSync(paths[0], JSON.stringify(a));
  for (const [content, status] of [
    [JSON.stringify(b), 0],
    ["{private-value", 1],
    [JSON.stringify({ ...b, secret: "private-value" }), 1],
    [" ".repeat(20000), 1],
  ]) {
    writeFileSync(paths[1], content);
    const child = spawnSync(
      process.execPath,
      ["scripts/check-pair-targets.mjs", ...paths],
      { encoding: "utf8" },
    );
    assert.equal(child.status, status);
    assert.equal(JSON.parse(child.stdout).deploymentVerified, false);
    assert(!/private-value|studio.test/.test(child.stdout + child.stderr));
  }
});
test("the two examples in Init work together and use fictional domains", async () => {
  const {readFile} = await import("node:fs/promises");
  const records = await Promise.all(["guest","links"].map(async id =>
    JSON.parse(await readFile(new URL("../public/examples/init/"+id+".json",import.meta.url),"utf8"))
  ));
  assert.equal(checkPair(records).ok,true);
  for(const app of records) {
    assert.match(app.publicOrigin,/\.test$/);
    assert.match(app.composerOrigin,/\.test$/);
  }
});
