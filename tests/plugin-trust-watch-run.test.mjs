import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { workerDiscovery } from "../src/lib/plugin-trust-discovery.ts";
import { evaluatePlugin, pluginTrustSnapshot } from "../src/lib/plugin-trust-contract.ts";
import { refreshPluginTrust } from "../src/lib/plugin-trust-refresh.ts";
import {
  openReviews,
  readWatch,
  resolveReview,
  runPluginTrustWatch,
  setWatchEnabled,
  watchView,
} from "../src/lib/plugin-trust-watch-run.ts";

const committed = pluginTrustSnapshot.parse(
  JSON.parse(
    readFileSync(
      new URL("../src/data/plugin-trust-20261107.json", import.meta.url),
      "utf8",
    ),
  ),
);

export function discoveryFor(snapshot, { version = null, failSlug = null } = {}) {
  const packages = new Map(snapshot.packages.map((p) => [p.slug, p]));
  return {
    async getPackage({ did, slug }) {
      const p = packages.get(slug);
      if (failSlug === slug) throw Error("fictional registry failure");
      return {
        did: p.did,
        slug: p.slug,
        handle: p.handle,
        cid: p.profileCid,
        uri: p.profileUri,
        labels: p.profileLabels,
        profile: {
          name: p.name,
          license: p.license,
          security: p.securityContact ? [{ url: "https://fictional.invalid" }] : [],
          extensions: {
            "com.emdashcms.experimental.package.profileExtension": {
              repository: p.repository,
              releasePolicy: { requireProvenance: p.requireProvenance },
            },
          },
        },
        releaseHistoryComplete: p.historyComplete,
      };
    },
    async getLatestRelease({ did, package: slug }) {
      const p = packages.get(slug);
      if (failSlug === slug) throw Error("fictional registry failure");
      const bumped = version && version[slug];
      return {
        did: p.did,
        package: p.slug,
        cid: bumped ? "bafyrei" + "b".repeat(50) : p.releaseCid,
        uri: p.releaseUri,
        version: bumped ? bumped : p.version,
        indexedAt: p.indexedAt,
        release: {
          artifacts: {
            package: { checksum: bumped ? "b" + "a".repeat(50) : p.checksum },
          },
          requires: { "env:emdash": p.requires },
          repo: p.repository,
        },
        labels: p.labels,
      };
    },
  };
}

test("an unchanged observation keeps the inspected artifact evidence", async () => {
  const next = await refreshPluginTrust(
    committed,
    discoveryFor(committed),
    new Date("2026-11-08T00:00:00Z"),
  );
  assert.equal(next.packages.every((p) => p.refreshFailed === false), true);
  assert.deepEqual(
    next.packages.map((p) => p.inspection?.sha256),
    committed.packages.map((p) => p.inspection?.sha256),
  );
  assert.equal(next.observedAt, "2026-11-08T00:00:00.000Z");
});

test("a new release drops stale artifact evidence and keeps identity", async () => {
  const next = await refreshPluginTrust(
    committed,
    discoveryFor(committed, {
      version: { "emdash-stripe-checkout": "9.9.9" },
    }),
    new Date("2026-11-08T00:00:00Z"),
  );
  const changed = next.packages.find(
    (p) => p.slug === "emdash-stripe-checkout",
  );
  assert.equal(changed.version, "9.9.9");
  assert.equal(changed.inspection, null);
  assert.equal(changed.refreshFailed, false);
});

test("one failed package is retained as failed without manufacture", async () => {
  const next = await refreshPluginTrust(
    committed,
    discoveryFor(committed, { failSlug: "freeform" }),
    new Date("2026-11-08T00:00:00Z"),
  );
  const failed = next.packages.find((p) => p.slug === "freeform");
  assert.equal(failed.refreshFailed, true);
  assert.equal(failed.version, "1.3.0");
  assert.equal(
    next.packages.find((p) => p.slug === "emdash-stripe-checkout").refreshFailed,
    false,
  );
});

function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(
      new URL("../migrations/0022_plugin_trust_watch.sql", import.meta.url),
      "utf8",
    ),
  );
  const statement = (sql, params = []) => ({
    bind(...values) {
      return statement(sql, values);
    },
    async first() {
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async all() {
      return { success: true, results: sqlite.prepare(sql).all(...params) };
    },
    async run() {
      const result = sqlite.prepare(sql).run(...params);
      return { success: true, meta: { changes: Number(result.changes) } };
    },
  });
  return { db: { prepare: statement }, sqlite };
}

test("the watch stays off until the owner enables it", async () => {
  const { db } = database();
  assert.equal(
    (await runPluginTrustWatch(db, { discovery: discoveryFor(committed), committed }))
      .state,
    "disabled",
  );
  const watch = await setWatchEnabled(db, true, new Date("2026-11-08T00:00:00Z"));
  assert.equal(watch.enabled, true);
  assert.equal(watch.state, "never");
});

test("a successful run stores the snapshot and a changed run raises deduplicated reviews", async () => {
  const { db } = database();
  const now = new Date("2026-11-08T00:00:00Z");
  await setWatchEnabled(db, true, now);
  const first = await runPluginTrustWatch(db, {
    discovery: discoveryFor(committed),
    committed,
    now,
  });
  assert.deepEqual(first, { state: "ok", reviews: 0 });
  let watch = await readWatch(db);
  assert.equal(watch.state, "ok");
  assert.equal(watch.snapshot.observedAt, "2026-11-08T00:00:00.000Z");
  assert.equal((await openReviews(db)).length, 0);

  const next = new Date("2026-11-09T00:00:00Z");
  const changed = await runPluginTrustWatch(db, {
    discovery: discoveryFor(committed, {
      version: { "emdash-stripe-checkout": "9.9.9" },
    }),
    committed,
    now: next,
  });
  assert.equal(changed.state, "ok");
  assert.equal(changed.reviews > 0, true);
  const reviews = await openReviews(db);
  assert.equal(reviews.length, changed.reviews);
  assert.equal(reviews.every((item) => item.slug === "emdash-stripe-checkout"), true);
  assert.equal(reviews.some((item) => item.code === "RELEASE_CHANGED"), true);
  assert.equal(reviews.some((item) => item.code === "ARTIFACT_CHANGED"), true);

  const repeated = await runPluginTrustWatch(db, {
    discovery: discoveryFor(committed, {
      version: { "emdash-stripe-checkout": "9.9.9" },
    }),
    committed,
    now: new Date("2026-11-10T00:00:00Z"),
    force: true,
  });
  assert.deepEqual(repeated, { state: "ok", reviews: 0 });
  assert.equal((await openReviews(db)).length, reviews.length);

  const firstKey = reviews[0].key;
  assert.equal(await resolveReview(db, firstKey, new Date("2026-11-10T00:00:00Z")), true);
  assert.equal(await resolveReview(db, firstKey, new Date("2026-11-10T00:00:00Z")), false);
  assert.equal((await openReviews(db)).length, reviews.length - 1);
  watch = await readWatch(db);
  assert.equal(watch.state, "ok");
});

test("a registry failure is shown as failed and keeps the last good snapshot", async () => {
  const { db } = database();
  await setWatchEnabled(db, true, new Date("2026-11-08T00:00:00Z"));
  await runPluginTrustWatch(db, {
    discovery: discoveryFor(committed),
    committed,
    now: new Date("2026-11-08T00:00:00Z"),
  });
  const good = await readWatch(db);
  const failed = await runPluginTrustWatch(db, {
    discovery: discoveryFor(committed, { failSlug: "freeform" }),
    committed,
    now: new Date("2026-11-09T00:00:00Z"),
  });
  assert.deepEqual(failed, { state: "failed", error: "partial-observation" });
  const after = await readWatch(db);
  assert.equal(after.state, "failed");
  assert.equal(after.error, "partial-observation");
  assert.equal(after.snapshot.observedAt, good.snapshot.observedAt);
});

test("the daily guard skips a second run and force overrides it", async () => {
  const { db } = database();
  await setWatchEnabled(db, true, new Date("2026-11-08T00:00:00Z"));
  await runPluginTrustWatch(db, {
    discovery: discoveryFor(committed),
    committed,
    now: new Date("2026-11-08T00:00:00Z"),
  });
  assert.deepEqual(
    await runPluginTrustWatch(db, {
      discovery: discoveryFor(committed),
      committed,
      now: new Date("2026-11-08T04:00:00Z"),
    }),
    { state: "skipped" },
  );
  assert.equal(
    (
      await runPluginTrustWatch(db, {
        discovery: discoveryFor(committed),
        committed,
        now: new Date("2026-11-08T04:00:00Z"),
        force: true,
      })
    ).state,
    "ok",
  );
});

test("the view exposes availability, state and open reviews", async () => {
  const { db } = database();
  const off = await watchView(db);
  assert.equal(off.available, true);
  assert.equal(off.enabled, false);
  assert.equal(off.state, "never");
  assert.deepEqual(off.reviews, []);
  const unavailable = await watchView(undefined);
  assert.equal(unavailable.available, false);
});

// Route both requests into a fixture and retain only an in-memory watch.
const listing = committed.packages[0];
const withdrawn = {
  ...listing.profileLabels[0],
  val: "listing-withdrawn",
  cts: "2026-11-07T14:00:00.000Z",
};
const restored = { ...withdrawn, neg: true, cts: "2026-11-07T15:00:00.000Z" };
function withListing(labels) {
  const source = discoveryFor(committed);
  return workerDiscovery(async (input) => {
    const url = new URL(input);
    const params = Object.fromEntries(url.searchParams);
    if (url.pathname.endsWith(".getPackage")) {
      const pkg = await source.getPackage(params);
      if (pkg.slug === listing.slug) pkg.labels = labels;
      return Response.json(pkg);
    }
    assert.ok(url.pathname.endsWith(".getLatestRelease"));
    return Response.json(await source.getLatestRelease(params));
  });
}

test("a listing-only withdrawal reaches the watch once, a newer reversal wins in either order", async () => {
  const { db } = database();
  const now = new Date("2026-11-08T00:00:00Z");
  await setWatchEnabled(db, true, now);
  const run = (labels) =>
    runPluginTrustWatch(db, {
      committed,
      now,
      force: true,
      discovery: withListing(labels),
    });
  const raised = await run([withdrawn, withdrawn]);
  assert.deepEqual(raised, { state: "ok", reviews: 1 });
  const [item] = await openReviews(db);
  assert.equal(item.code, "PROFILE_WITHDRAWN");
  assert.equal(item.severity, "block");
  const check = async (active) => {
    const { snapshot } = await readWatch(db);
    const p = snapshot.packages[0];
    assert.equal(p.releaseCid, listing.releaseCid);
    assert.deepEqual(p.labels, listing.labels);
    assert.deepEqual(p.inspection, listing.inspection);
    assert.equal(
      evaluatePlugin(p, snapshot, now).reasons.some(
        (r) => r.code === "PROFILE_WITHDRAWN",
      ),
      active,
    );
  };
  await check(true);
  assert.equal((await run([withdrawn])).reviews, 0);
  assert.equal((await run([restored, withdrawn])).reviews, 0);
  await check(false);
  assert.equal((await run([withdrawn, restored])).reviews, 0);
  assert.equal((await openReviews(db)).length, 1);
  await resolveReview(db, item.key, now);
  assert.equal((await run([restored, withdrawn])).reviews, 0);
  assert.equal(
    (await run([{ ...withdrawn, cts: "2026-11-07T16:00:00.000Z" }])).reviews,
    1,
  );
  assert.equal((await openReviews(db))[0].key, item.key);
  await check(true);
  assert.equal((await run([])).reviews, 0);
  await check(false);
});

test("missing or unbound package labels cannot replace the last good watch snapshot", async () => {
  const { db } = database();
  const now = new Date("2026-11-08T00:00:00Z");
  await setWatchEnabled(db, true, now);
  const run = (labels) =>
    runPluginTrustWatch(db, {
      committed,
      now,
      force: true,
      discovery: withListing(labels),
    });
  assert.equal((await run([withdrawn])).state, "ok");
  const last = (await readWatch(db)).snapshot;
  for (const invalid of [
    undefined,
    null,
    "bad",
    [{}],
    Array(31).fill(withdrawn),
    [{ ...withdrawn, uri: listing.releaseUri }],
    [{ ...withdrawn, cid: listing.releaseCid }],
    [{ ...withdrawn, src: "did:web:fictional.invalid" }],
    [withdrawn, { ...withdrawn, neg: true }],
  ]) {
    await run(invalid);
    const after = await readWatch(db);
    assert.equal(after.error, "partial-observation");
    assert.deepEqual(after.snapshot, last);
  }
});

test("an existing two-package watch adopts a larger curation without dropping the last good result on failure", async () => {
  const { db } = database();
  const {currentObservation}=await import("../src/lib/plugin-trust-baseline.ts");
  const now=new Date(Date.parse(currentObservation.observedAt)+60000);
  await setWatchEnabled(db,true,now);
  const run=(input,failSlug)=>runPluginTrustWatch(db,{now,committed:input,force:true,discovery:discoveryFor(input,{failSlug})});
  await run(committed);
  assert.equal((await readWatch(db)).snapshot.packages.length,2);
  await run(currentObservation,"seo-toolkit");
  assert.equal((await readWatch(db)).snapshot.packages.length,2);
  await run(currentObservation);
  assert.deepEqual((await readWatch(db)).snapshot.packages.map(p=>p.slug),currentObservation.packages.map(p=>p.slug));
});
