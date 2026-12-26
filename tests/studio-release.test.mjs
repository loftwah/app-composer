import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readRelease,
  sourceLink,
  albumCandidate,
} from "../src/lib/studio-release.ts";
const a = "a".repeat(64),
  b = "b".repeat(64);
const t = {
  planId: "plan_a",
  revision: 2,
  workId: "plan_a",
  workRevision: 2,
  assetId: "asset_a",
  title: "Long way",
  sha256: a,
  mime: "audio/mpeg",
  durationMs: 5000,
  source: "upload",
};
const sample = {
  schema: "studio.release/1",
  projectId: "prj_test",
  releaseId: "rel_" + "e".repeat(32),
  revision: 5,
  state: "approved",
  availability: "present",
  ready: true,
  reason: "",
  spec: {
    title: "Station",
    artist: "Example",
    edition: "Demo",
    kind: "single",
    tracks: [t],
    cover: { id: "asset_b", sha256: b },
  },
};
const read = (r) => readRelease(JSON.stringify(r));
test("release records accept only bounded references and a fixed Studio destination", () => {
  assert.deepEqual(read({ ...sample, prompt: "no", callback: "no" }), sample);
  assert.match(
    sourceLink(read(sample)),
    /^https:\/\/media\.loftwah\.com\/studio\?release=rel_/,
  );
  assert.throws(() => read({ ...sample, projectId: "../elsewhere" }));
  assert.throws(() => read({ ...sample, state: "withdrawn" }));
  assert.throws(() =>
    read({ ...sample, spec: { ...sample.spec, tracks: [t, t] } }),
  );
});
test("album candidate requires matching private sources and drops internal context", () => {
  const files = new Map([
    [a, "Night bus.mp3"],
    [b, "cover.jpg"],
  ]);
  const build = (f, date = "2026-03-01") =>
    albumCandidate(read(sample), f, "night-bus", date);
  assert.equal(build(new Map()), null);
  assert.equal(build(files, "2026-02-31"), null);
  assert.equal(build(new Map([...files, [a, "../audio.mp3"]])), null);
  assert.deepEqual(build(files), {
    slug: "night-bus",
    public: false,
    title: "Station",
    artist: "Example",
    releaseType: "single",
    releaseDate: "2026-03-01",
    cover: "cover.jpg",
    tracks: [{ title: "Long way", file: "Night bus.mp3" }],
  });
});
