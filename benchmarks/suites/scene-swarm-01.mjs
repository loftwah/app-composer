import assert from "node:assert/strict";
import receipt from "../creative-production/scene-swarm-01.json" with { type: "json" };
import { check } from "./_checks.mjs";
export const id = "scene-swarm-01";
export const name = "Five objects, two builders and one revision";
const digest = (v) => assert.match(v, /^[a-f0-9]{64}$/);
const positive = (v) => assert(Number.isFinite(v) && v > 0);
function builds(r) {
  assert.equal(r.version, 1);
  for (const value of [r.runnerSha256, r.manifestSha256, r.rubricSha256])
    digest(value);
  const rows = [r.serial, r.parallel].map((batch, i) => {
    assert.equal(batch.concurrency, i + 1);
    for (const ms of [batch.wallMs, batch.totalMs, batch.p50Ms, batch.p95Ms])
      positive(ms);
    assert(batch.p50Ms <= batch.p95Ms);
    assert.equal(batch.tasks.length, 5);
    return batch.tasks
      .map((t) => {
        positive(t.elapsedMs);
        digest(t.geometrySha256);
        for (const n of [t.meshes, t.triangles])
          assert(Number.isSafeInteger(n) && n > 0);
        return [t.id, t.geometrySha256, t.meshes, t.triangles];
      })
      .sort(([a], [b]) => a.localeCompare(b));
  });
  assert.deepEqual(
    rows[0].map((t) => t[0]),
    ["buoy", "dinghy", "ferry", "lighthouse", "pier"],
  );
  assert.deepEqual(rows[0], rows[1]);
  return (
    "Five matching geometry records. Serial " +
    r.serial.wallMs +
    " ms. Two workers " +
    r.parallel.wallMs +
    " ms."
  );
}
function isolation(r) {
  const s = r.isolation;
  assert.equal(s.uid, 10001);
  assert.equal(s.network, "none");
  assert.equal(s.readOnly, true);
  assert.equal(s.canaryDenied, true);
  assert.equal(r.costUSD, 0);
  return "The local job ran without external networking. The test file outside the project stayed out of reach.";
}
function delivery(r) {
  assert.deepEqual([...r.edits].sort(), ["buoy", "dinghy"]);
  assert.deepEqual([...r.protected].sort(), ["ferry", "lighthouse", "pier"]);
  for (const key of ["native", "portable", "protectedUnchanged"])
    assert.equal(r.reopen[key], true);
  const files = [r.blendSha256, r.glbSha256, r.videoSha256];
  files.forEach(digest);
  assert.equal(new Set(files).size, 3);
  for (const n of [r.width, r.height, r.frames, r.fps]) positive(n);
  const duration = r.frames / r.fps;
  assert(duration >= 10 && duration <= 15);
  return (
    r.frames +
    " frames at " +
    r.fps +
    " fps. The edit kept three protected objects intact."
  );
}
export function run() {
  return [
    check("builds", "Did both builds produce the same geometry?", () =>
      builds(receipt),
    ),
    check("isolation", "Did the runner stay within its limits?", () =>
      isolation(receipt),
    ),
    check("delivery", "Did the revision survive export and reopen?", () =>
      delivery(receipt),
    ),
    check("controls", "Would an incomplete handoff fail?", () => {
      for (const [verify, breakIt] of [
        [builds, (r) => r.parallel.tasks.pop()],
        [builds, (r) => r.serial.tasks[1].triangles++],
        [isolation, (r) => (r.isolation.canaryDenied = false)],
        [delivery, (r) => (r.reopen.protectedUnchanged = false)],
        [delivery, (r) => (r.frames = 1)],
      ]) {
        const copy = structuredClone(receipt);
        breakIt(copy);
        assert.throws(() => verify(copy), assert.AssertionError);
      }
      return "Missing geometry, a changed mesh, exposed test data, a damaged revision and an incomplete film all fail.";
    }),
  ];
}
