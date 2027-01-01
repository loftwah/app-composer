import test from "node:test";
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { checkWatch } from "../scripts/share-watch-report.mjs";
import { compareWatch, watchReport } from "../src/lib/share-watch.ts";

const project = "composer-media-studio",
  revision = "a".repeat(40);
const text = "hello",
  sha = hash("sha256", text);
const path = "/media-studio/watch/studio-social-kit.vtt";
const row = {
  project,
  path,
  state: "remote",
  sha: "",
  uses: [{ id: "studio", credit: "Original author", hidden: false }],
};
const release = { revision, rows: [row] };
function responder(response, calls = [], switchBuild = false) {
  return async (url, options) => {
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.method, undefined);
    calls.push(url);
    if (url === "https://composer.loftwah.com/build.json")
      return Response.json({
        app: "app-composer",
        commit: switchBuild && calls.length > 1 ? "b".repeat(40) : revision,
      });
    return response();
  };
}
const vtt = (body = text, headers = {}) =>
  new Response(body, {
    headers: { "Content-Type": "text/vtt; charset=utf-8", ...headers },
  });
const read = (data = release, prior, answer = () => vtt()) =>
  checkWatch(data, project, prior, responder(answer));
test("read only declared and visible or committed public paths for the selected project", async () => {
  const calls = [];
  const other = [
    { project: "other", path: "/media-studio/watch/overview.vtt" },
    { path: "/media-studio/watch/unregistered.mp4" },
    { path: "https://fiction.invalid/event" },
    { path: "/media-studio/watch/../private" },
    { path: "/media-studio/watch/walkthrough.vtt", state: "withdrawn" },
    { path: "/media-studio/watch/media-studio-teaser-recut.vtt", uses: [] },
  ];
  const output = await checkWatch(
    { revision, rows: [row, ...other.map((o) => ({ ...row, ...o }))] },
    project,
    null,
    responder(() => vtt(), calls),
  );
  assert.deepEqual(calls, [
    "https://composer.loftwah.com/build.json",
    "https://composer.loftwah.com" + path,
    "https://composer.loftwah.com/build.json",
  ]);
  assert.equal(output.findings[0].state, "observed");
  assert.equal(output.findings[0].current.sha, sha);
  assert.equal(output.findings[0].current.bytes, 5);
  assert.equal(output.findings[0].uses[0].credit, "Original author");
  await assert.rejects(
    checkWatch(
      release,
      project,
      null,
      responder(() => vtt(), [], true),
    ),
    /served build/,
  );
  await assert.rejects(checkWatch(release, "other", output), /same project/);
});
test("separate manifest, Git copies and last successful observation across a failed check", async () => {
  const source = {
    revision,
    rows: [
      { ...row, uses: [], state: "unlisted", sha },
      { ...row, path: "/other.vtt", sha, state: "listed" },
      { ...row, path: "/secret.vtt", sha, state: "withdrawn" },
    ],
  };
  const first = await read(source);
  assert.equal(first.findings[0].state, "matched");
  assert.deepEqual(first.findings[0].copies, []);
  assert.deepEqual(first.findings[0].gitCopies, ["/other.vtt"]);
  const retry = await read(
    source,
    first,
    () => new Response(null, { status: 404 }),
  );
  assert.equal(retry.findings[0].state, "missing");
  assert.equal(retry.findings[0].current, undefined);
  const next = await read(source, retry, () => vtt("different"));
  assert.deepEqual(next.findings[0].flags, ["changed", "replaced"]);
  assert.equal(next.findings[0].previous.sha, sha);
  const mismatched = await read({
    revision,
    rows: [{ ...row, uses: [{ hidden: false, expected: "f".repeat(64) }] }],
  });
  assert.equal(mismatched.findings[0].state, "changed");
});
test("withdrawal and disappearance never replay an earlier remote path or credit", async () => {
  const first = await read();
  const hidden = { revision, rows: [{ ...row, state: "withdrawn" }] };
  const calls = [];
  const next = await checkWatch(
    hidden,
    project,
    first,
    responder(() => vtt(), calls),
  );
  assert.equal(calls.length, 2);
  assert.equal(next.findings[0].state, "withdrawn");
  assert.deepEqual(next.findings[0].uses, []);
  assert.equal(next.findings[0].previous.sha, sha);
  assert.equal(compareWatch(first, hidden).files[0].state, "withdrawn");
  assert.equal(
    compareWatch(first, { revision, rows: [] }).files[0].state,
    "absent",
  );
  const restored = await read(release, next);
  assert.equal(restored.findings[0].previous.sha, sha);
  assert.deepEqual(restored.findings[0].flags, ["observed"]);
});
test("partial, empty, oversized, denied and malformed responses never establish a digest", async () => {
  for (const response of [
    () => new Response(null, { status: 403 }),
    () => new Response(null, { status: 206 }),
    () => new Response("html"),
    () => vtt(""),
    () => vtt(text, { "content-length": "6" }),
    () => vtt(text, { "content-range": "bytes 0-4/80" }),
    () => vtt(text, { "content-encoding": "br" }),
    () => {
      throw Error("private");
    },
  ]) {
    const result = await read(release, null, response);
    assert.equal(result.findings[0].state, "unavailable");
    assert.equal(result.findings[0].current, undefined);
  }
  const tooLarge = await read(release, null, () =>
    vtt(text, { "content-length": "134217729" }),
  );
  assert.equal(tooLarge.findings[0].state, "skipped");
});
test("imports discard saved findings, validate scope and reject duplicate rows", async () => {
  const first = await read();
  first.findings[0].uses[0].credit = "forged";
  assert.equal(
    compareWatch(first, release).files[0].uses[0].credit,
    "Original author",
  );
  assert.throws(() =>
    watchReport({
      ...first,
      observations: [...first.observations, ...first.observations],
    }),
  );
  first.observations[0].path = "https://fiction.invalid";
  assert.throws(() => watchReport(first));
});
test("a Git match never overrides different, missing or unavailable served bytes", async () => {
  const other = "/media-studio/watch/overview.vtt";
  const data = {
    revision,
    rows: [
      { ...row, sha, state: "listed" },
      { ...row, sha, path: other, state: "listed" },
    ],
  };
  for (const [expected, second] of [
    ["changed", () => vtt("different")],
    ["missing", () => new Response(null, { status: 404 })],
    ["unavailable", () => new Response(null, { status: 403 })],
    ["matched", () => vtt()],
  ]) {
    let count = 0;
    const output = await read(data, null, () =>
      count++ === 0 ? vtt() : second(),
    );
    assert.equal(output.findings[1].state, expected);
    assert.deepEqual(
      output.findings[0].copies,
      expected === "matched" ? [other] : [],
    );
    assert.deepEqual(output.findings[0].gitCopies, []);
    const hidden = compareWatch(output, {
      revision,
      rows: [data.rows[0], { ...data.rows[1], state: "withdrawn" }],
    });
    assert.deepEqual(hidden.files[0].copies, []);
    assert.deepEqual(hidden.files[0].gitCopies, []);
  }
});

test("bucket evidence counts registered references without disclosing private object names or inferring deletion", async () => {
  const { compareBucket } = await import("../scripts/share-watch-report.mjs");
  const { files } = await import("../src/lib/watch-files.ts");
  const object = {
    key: files["studio-social-kit.vtt"].key,
    size: 12,
    etag: "private-validator",
  };
  const extra = { ...object, key: "private/hidden" };
  const result = await compareBucket(release, [object, extra]);
  assert.deepEqual(result.projects, [
    { project, present: 1, unconfirmed: 0, bytes: 12 },
  ]);
  assert.equal(result.outsideRegistry, 1);
  assert.equal(result.downloads.confirmed, 0);
  assert.doesNotMatch(
    JSON.stringify(result),
    /private|studio-social-kit|Original author/,
  );
  const partial = await compareBucket(release, [extra]);
  assert.equal(partial.projects[0].unconfirmed, 1);
  const hidden = await compareBucket(
    { ...release, rows: [{ ...row, state: "withdrawn" }] },
    [object],
  );
  assert.deepEqual(hidden.projects, []);
  await assert.rejects(compareBucket(release, [object, object]), /listing/);
  await assert.rejects(
    compareBucket(release, [{ ...object, size: -1 }]),
    /listing/,
  );
});
