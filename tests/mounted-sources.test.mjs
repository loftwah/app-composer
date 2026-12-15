import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import lock from "../composition.lock.json" with { type: "json" };
import { mountedApps } from "../src/lib/composition.ts";
import { compositionHistory } from "../src/lib/composition-history.ts";
import { inspectMountedSource } from "../scripts/inspect-mounted-sources.mjs";

const guest = lock.apps[0];
const next = "d".repeat(40);
function record(state, apps) {
  const manifest_json = JSON.stringify({ apps, spec: { token: "synthetic private value" } });
  const id = createHash("sha256").update(manifest_json).digest("hex");
  return { id, state, manifest_json, created_at: "2026-12-15 11:50:50" };
}

test("a newer check or staged candidate never becomes the installed revision", async () => {
  const active = record("active", lock.apps);
  const stage = record("staged", [{ ...guest, commit: next }]);
  const checked = [{ id: guest.id, repository: guest.repository, commit_sha: next, reviewed: "2026-12-15" }];
  const history = await compositionHistory(mountedApps, active.id, checked, [active, stage]);
  assert.equal(history.verified, true);
  assert.equal(history.entries[0].revisions[0].commit, guest.commit);
  assert.equal(history.checked[0].commit, next);
  assert.equal(history.entries[1].state, "staged");
  assert.doesNotMatch(JSON.stringify(history), /synthetic private value|manifest_json/);
  for (const records of [[], [stage], [active, active], [{ ...active, manifest_json: "{}" }]]) {
    assert.equal((await compositionHistory(mountedApps, active.id, checked, records)).verified, false);
  }
});

test("history omits foreign sources, mismatched origins and malformed records", async () => {
  const changed = record("active", [{ ...guest, repository: "https://example.org/" }]);
  const unknown = record("rejected", [{ ...guest, id: "other" }]);
  const history = await compositionHistory(mountedApps, changed.id, [], [changed, unknown, { ...unknown, id: "bad" }]);
  assert.equal(history.verified, false);
  assert.equal(history.omitted, true);
  assert.deepEqual(history.entries, []);
});

function fixture(app, override = {}) {
  const repo = app.repository.replace("https://github.com/", "");
  const metadata = { full_name: repo, visibility: "public", private: false };
  const file = { type: "file", encoding: "base64", content: Buffer.from(JSON.stringify(app.manifest)).toString("base64") };
  return async (url, init) => {
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "manual");
    assert(!new Headers(init.headers).has("authorization"));
    if (url.endsWith(repo)) return override.repo || Response.json(metadata);
    if (url.endsWith("/branches/main")) return Response.json({name:"main",commit:{sha:next}});
    if (url.endsWith("app.manifest.json?ref=" + app.commit)) return override.file || Response.json(file);
    assert.equal(url, "https://composer.loftwah.com/" + app.id + "/build.json");
    return override.build || Response.json({app: app.id, revision: app.commit});
  };
}

test("both public pins use the same verifier even if main has moved", async () => {
  for (const app of lock.apps) {
    const report = await inspectMountedSource(app, fixture(app));
    assert.equal(report.matchesMain, false);
    assert.equal(report.installed, app.commit);
    assert.equal(report.manifestDigest, app.manifestDigest);
  }
});

test("deleted, renamed, private, limited, invalid or mismatched sources fail closed", async () => {
  for (const [override, expected] of [
    [{repo: Response.json({private:true})}, /identity/],
    [{repo: new Response(null, {status:301})}, /moved/],
    [{repo: new Response(null, {status:429})}, /rate limit/],
    [{file: new Response(null, {status:404})}, /404/],
    [{file: Response.json({type:"file",encoding:"base64",content:"invalid"})}, /unreadable/],
    [{file: Response.json({type:"file",encoding:"base64",content:"e30="})}, /digest/],
    [{build: Response.json({app: guest.id,revision: next})}, /differs/],
  ]) await assert.rejects(inspectMountedSource(guest, fixture(guest, override)), expected);
  await assert.rejects(inspectMountedSource(guest, () => { throw Error("synthetic secret"); }), /unreachable/);
});
