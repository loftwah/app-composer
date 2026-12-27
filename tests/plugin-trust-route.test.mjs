import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  currentObservation,
  previousObservation,
} from "../src/lib/plugin-trust-baseline.ts";
import { managePluginTrust } from "../src/lib/plugin-trust.ts";

const origin = "https://composer.loftwah.com";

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

const runtime = (db) => ({
  DB: db,
  PUBLIC_ORIGIN: origin,
  RESOURCE_ENVIRONMENT: "production",
});
const admin = { id: "fictional-owner-0001", role: 50 };

function context({ method = "GET", body = null, search = "", role = 50 } = {}) {
  const url =
    origin + "/_emdash/api/plugins/composer-stacks/pluginTrustRead" + search;
  const request = new Request(url, {
    method,
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: body === null ? undefined : JSON.stringify(body),
  });
  return {
    user: { ...admin, role },
    request,
    input: body ?? undefined,
  };
}

test("the route requires a signed-in administrator", async () => {
  const { db } = database();
  await assert.rejects(
    managePluginTrust(context({ role: 20 }), runtime(db)),
    (error) => error.status === 403,
  );
});

test("the read view exposes the disabled watch and no invented reviews", async () => {
  const { db } = database();
  const view = await managePluginTrust(context(), runtime(db));
  assert.equal(view.watchState.available, true);
  assert.equal(view.watchState.enabled, false);
  assert.equal(view.watchState.state, "never");
  assert.equal(view.watch.automatic, false);
  assert.deepEqual(view.watchState.reviews, []);
  assert.equal(view.watch.previousAt, previousObservation.observedAt);
  assert.equal(view.watch.latestAt, currentObservation.observedAt);
  assert.ok(
    Date.parse(view.watch.previousAt) < Date.parse(view.watch.latestAt),
  );
  for (const item of currentObservation.packages) {
    const checked = view.snapshot.packages.find(
      (p) => p.did === item.did && p.slug === item.slug,
    );
    assert.equal(checked?.inspection?.version, item.version);
    assert.equal(checked.inspection.sha256, item.inspection.sha256);
  }
});

test("enabling the watch persists and is reflected in the view", async () => {
  const { db } = database();
  const view = await managePluginTrust(
    context({ method: "POST", body: { action: "watch", enabled: true } }),
    runtime(db),
  );
  assert.equal(view.watchState.enabled, true);
  assert.equal(view.watch.automatic, true);
  const again = await managePluginTrust(context(), runtime(db));
  assert.equal(again.watchState.enabled, true);
});

test("pausing the watch persists", async () => {
  const { db } = database();
  await managePluginTrust(
    context({ method: "POST", body: { action: "watch", enabled: true } }),
    runtime(db),
  );
  const view = await managePluginTrust(
    context({ method: "POST", body: { action: "watch", enabled: false } }),
    runtime(db),
  );
  assert.equal(view.watchState.enabled, false);
  assert.equal(view.watch.automatic, false);
});

test("unsupported or over-broad actions are refused without writes", async () => {
  const { db, sqlite } = database();
  for (const body of [
    { action: "watch", enabled: "yes" },
    { action: "watch", enabled: true, extra: true },
    { action: "install" },
    { action: "resolve", key: "not-a-review" },
  ])
    await assert.rejects(
      managePluginTrust(context({ method: "POST", body }), runtime(db)),
      (error) => error.status === 400,
      JSON.stringify(body),
    );
  assert.equal(
    sqlite
      .prepare("SELECT COUNT(*) AS count FROM composer_plugin_trust_watch")
      .get().count,
    0,
  );
  assert.equal(
    sqlite
      .prepare("SELECT COUNT(*) AS count FROM composer_plugin_trust_reviews")
      .get().count,
    0,
  );
});

test("query overrides are refused", async () => {
  const { db } = database();
  await assert.rejects(
    managePluginTrust(context({ search: "?target=other" }), runtime(db)),
    (error) => error.status === 400,
  );
});

test("another environment or origin is refused", async () => {
  const { db } = database();
  await assert.rejects(
    managePluginTrust(context(), {
      ...runtime(db),
      RESOURCE_ENVIRONMENT: "preview",
    }),
    (error) => error.status === 403,
  );
  const other = context();
  other.request = new Request(
    "https://fictional.example/_emdash/api/plugins/composer-stacks/pluginTrustRead",
    { headers: { Origin: origin } },
  );
  await assert.rejects(
    managePluginTrust(other, runtime(db)),
    (error) => error.status === 403,
  );
});

test("resolving an unknown review reports not found", async () => {
  const { db } = database();
  await assert.rejects(
    managePluginTrust(
      context({
        method: "POST",
        body: {
          action: "resolve",
          key: "plugin-trust:did:plc:fictional:package:x",
        },
      }),
      runtime(db),
    ),
    () => true,
  );
});

test("the last complete watched pair drives the report even after a failed refresh", async (t) => {
  const { db, sqlite } = database();
  const original = await managePluginTrust(context(), runtime(db));
  // Keep the watched record newer even immediately after a baseline refresh.
  t.mock.timers.enable({
    apis: ["Date"],
    now: Date.parse(original.snapshot.observedAt) + 2 * 3600_000,
  });
  const snapshot = structuredClone(original.snapshot);
  snapshot.observedAt = new Date(Date.now() - 3600_000).toISOString();
  snapshot.packages[0].name = "Fictional watched release";
  snapshot.host.emdash = "1.0.0";
  const store = (value) =>
    sqlite
      .prepare(
        "INSERT OR REPLACE INTO composer_plugin_trust_watch (id,enabled,last_state,last_run_at,snapshot_json,updated_at) VALUES ('default',1,'failed',?,?,?)",
      )
      .run(
        new Date().toISOString(),
        JSON.stringify(value),
        new Date().toISOString(),
      );
  store(snapshot);
  const view = await managePluginTrust(context(), runtime(db));
  assert.equal(view.snapshot.observedAt, snapshot.observedAt);
  assert.equal(view.snapshot.packages[0].name, snapshot.packages[0].name);
  assert.equal(view.watch.previousAt, original.snapshot.observedAt);
  assert.equal(view.watch.latestAt, snapshot.observedAt);
  assert.equal(view.watch.stale, true);
  assert.equal(
    view.snapshot.packages.every((p) => p.refreshFailed),
    true,
  );
  assert.equal(view.watchState.state, "failed");
  assert.equal(view.snapshot.host.emdash, original.snapshot.host.emdash);
  assert(!("snapshot" in view.watchState));
  for (const bad of [
    { ...snapshot, packages: [] },
    { ...snapshot, packages: [snapshot.packages[0], snapshot.packages[0]] },
    { ...snapshot, observedAt: "2099-01-01T00:00:00Z" },
    { ...snapshot, observedAt: "2020-01-01T00:00:00Z" },
    {},
  ]) {
    store(bad);
    const result = await managePluginTrust(context(), runtime(db));
    assert.equal(result.snapshot.observedAt, original.snapshot.observedAt);
    assert.equal(result.watchState.latestSnapshotAt, null);
  }
});

test("review advice is attributed, release-bound, reversible and isolated", async () => {
  const { db, sqlite } = database();
  sqlite.exec(
    readFileSync(
      new URL("../migrations/0064_plugin_decisions.sql", import.meta.url),
      "utf8",
    ),
  );
  const { reviewTarget } = await import("../src/lib/plugin-review.ts");
  const report = await managePluginTrust(context(), runtime(db));
  const target = reviewTarget(report.snapshot, report.snapshot.packages[0]);
  const body = { action: "review", target, choice: "defer", prior: 0 };
  const write = (input, role = 50, env = runtime(db)) =>
    managePluginTrust(context({ method: "POST", body: input, role }), env);
  for (const denied of [
    () => write(body, 10),
    () => write(body, 50, { ...runtime(db), RESOURCE_ENVIRONMENT: "staging" }),
    () => write({ ...body, target: target + "x" }),
    () => write({ ...body, actor: "other" }),
    () => write({ ...body, choice: "install" }),
  ])
    await assert.rejects(denied());
  const saved = await write(body);
  assert.equal(saved.history.length, 1);
  assert.equal(saved.history[0].actor, admin.id);
  await assert.rejects(write(body), (e) => e.status === 409);
  const read = await managePluginTrust(context(), runtime(db));
  assert.deepEqual(saved.history, read.history);
  const withdrawn = await write({
    ...body,
    prior: read.history[0].id,
    choice: "withdraw",
  });
  assert.deepEqual(
    withdrawn.history.map((x) => x.choice),
    ["withdraw", "defer"],
  );
  assert.equal(withdrawn.watch.automatic, false);
  assert.deepEqual(withdrawn.evaluations, report.evaluations);
});

test("an advisory requires the same immutable package and confirmed status", async () => {
  const { matchingAdvisory } = await import("../src/lib/plugin-review.ts");
  const p = currentObservation.packages[0];
  const record = { ...p, status: "confirmed", advisory: { id: "fixture" } };
  assert.equal(matchingAdvisory(p, record), record.advisory);
  for (const key of [
    "did",
    "slug",
    "version",
    "releaseCid",
    "checksum",
    "status",
  ])
    assert.equal(
      matchingAdvisory(p, { ...record, [key]: "withdrawn" }),
      undefined,
    );
});

test("an ambiguous, withdrawn or old Desk finding never becomes a clean result", async () => {
  const { securityDeskSource } = await import("../src/lib/plugin-review.ts");
  const { readAdvisory } = await import("../src/lib/plugin-trust-advisory.ts");
  const p = currentObservation.packages[0];
  const entry = {
    ...p,
    status: "confirmed",
    advisory: {
      source: "checked",
      adapter: "security-desk",
      checkedAt: currentObservation.observedAt,
      findings: [
        {
          id: "fixture",
          severity: "critical",
          summary: "Synthetic blocked release",
          url: null,
        },
      ],
      note: "Fixture",
    },
  };
  const read = (records) =>
    readAdvisory(securityDeskSource(records, currentObservation), p);
  assert.equal((await read([entry])).findings.length, 1);
  for (const rows of [
    [],
    [entry, entry],
    [{ ...entry, status: "withdrawn" }],
    [
      {
        ...entry,
        advisory: { ...entry.advisory, checkedAt: "2020-01-01T00:00:00Z" },
      },
    ],
  ])
    assert.equal((await read(rows)).source, "unknown");
});
