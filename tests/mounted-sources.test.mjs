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

import { reviewSources } from "../scripts/review-mounted-sources.mjs";
import { sourceReview } from "../src/lib/source-review.ts";
test("each review records a bounded result and expires with the lock", async () => {
  const original = JSON.stringify(lock);
  const report = await reviewSources(lock, (url, init) => {
    if (url.includes(guest.id)) return fixture(guest)(url,init);
    return new Response("sensitive detail",{status:403});
  });
  assert.equal(JSON.stringify(lock),original);
  assert.equal(sourceReview(guest.id,report).head,next);
  assert.match(sourceReview(lock.apps[1].id,report).message,/limited/);
  assert.doesNotMatch(JSON.stringify(report),/sensitive/);
  for (const key of ["repository","head","commit","manifestDigest","result"]) {
    const stale = structuredClone(report);
    stale.apps[0][key] = "other";
    assert.equal(sourceReview(guest.id,stale),null);
  }
  assert.equal(sourceReview(guest.id,{...report,composition:"changed"}),null);
});

import { verifyRevisionPair } from "../scripts/stage-mounted-composition.mjs";
import { compositionManifestDigest } from "../scripts/composition-release.mjs";
import { compositionServices } from "../scripts/deployment-target.mjs";
test("code-only staging refuses scope changes and mismatched production identities", () => {
  const previous = structuredClone(lock);
  delete previous.serviceNamespace;
  const seal = value => value.id = compositionManifestDigest(JSON.stringify({contract:1,apps:value.apps,spec:null}));
  seal(previous);
  const config = value => ({ name:"app-composer", account_id:"example", vars:{PUBLIC_ORIGIN:"https://composer.loftwah.com"},
    d1_databases:[{binding:"DB"}], services:compositionServices(value) });
  const live = config(previous);
  const candidate = structuredClone(previous);
  candidate.apps[0].commit = next;
  seal(candidate);
  const verify = (changes = {}) => verifyRevisionPair({...config(candidate),...changes},live,candidate,previous);
  verify();
  assert.throws(() => verify({account_id:"elsewhere"}));
  assert.throws(() => verify({d1_databases:[]}));
  assert.throws(() => verify({services:live.services}));
  candidate.apps[0].manifest.capabilities.push("other");
  assert.throws(() => verify());
  seal(candidate);
  assert.throws(() => verify());
});
