import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  analyticsSelection,
  analyticsWindow,
  readAnalyticsUsage,
  readProjectAnalytics,
} from "../src/lib/project-analytics.ts";
import { projectAnalyticsPlugin } from "../src/plugins/project-analytics.ts";
import { analyticsMcpScope } from "../src/lib/project-analytics-contract.ts";
import {
  checkDay,
  checkState,
  probeInterval,
  probeProject,
  projectMonitors,
} from "../src/lib/project-monitors.ts";

const now = Date.parse("2026-12-04T10:00:00Z");
const dayMs = 86_400_000;
const week = { from: "2026-11-27", to: "2026-12-03" };

test("Only known projects and equal, completed windows can be selected", () => {
  assert.deepEqual(analyticsWindow({ days: 7 }, now), { ...week, days: 7 });
  assert.deepEqual(analyticsWindow(week, now), { ...week, days: 7 });
  for (const input of [
    { ...week, days: 7 },
    { from: week.from },
    { ...week, to: "2026-12-04" },
    { days: 8 },
    { path: "/" },
  ])
    assert.equal(analyticsWindow(input, now), null);
  for (const input of [
    { ...week, project: "pirates" },
    { project: "fictional" },
    { project: "app-composer", url: "https://example.test/" },
  ])
    assert.equal(analyticsSelection(input, now), null);
  assert.equal(
    analyticsSelection({ project: "media-studio" }, now).project.endpoint,
    "https://media.loftwah.com/api/portfolio-analytics",
  );
  assert.equal(
    new Set(projectMonitors.map(({ project }) => project)).size,
    projectMonitors.length,
  );
  assert.ok(
    projectMonitors.every(({ project }) =>
      analyticsSelection({ project }, now),
    ),
  );
});

test("Usage distinguishes held comparisons, exact zero and coverage gaps", async (t) => {
  const selection = analyticsSelection({ project: "loftwahfm", ...week }, now);
  const metric = "listening_starts";
  let incomplete = false;
  let priorTotal = 0;
  t.mock.method(globalThis, "fetch", async (target) => {
    const url = new URL(target);
    assert.equal(url.origin, "https://fm.loftwah.com");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const current = from === week.from;
    const dailyValue = current ? 3 : priorTotal;
    const daily = Array.from(
      { length: incomplete && !current ? 6 : 7 },
      (_, i) => ({
        date: new Date(Date.parse(from) + i * dayMs).toISOString().slice(0, 10),
        value: dailyValue,
      }),
    );
    return Response.json({
      schema: "woodhouse.portfolio-analytics/1",
      project: "loftwahfm",
      timezone: "UTC",
      period: { from, to, days: 7, complete: true },
      coverage: { comparableFrom: "2026-11-01", limitations: [] },
      metrics: [
        {
          key: metric,
          label: "Listening starts",
          definition: "Starts",
          unit: "count",
          quality: "exact",
          value: dailyValue * 7,
          daily,
        },
      ],
    });
  });
  const fresh = await readAnalyticsUsage(selection, {}, "release", now);
  assert.equal(fresh.status, "reported");
  assert.equal(fresh.metrics[0].comparison.value, 0);
  assert.equal(fresh.metrics[0].comparison.delta, 21);
  assert.equal(fresh.metrics[0].comparison.percent, null);
  assert.equal(fresh.metrics[0].readDays, 7);
  assert.ok(fresh.missingMeasures.includes("listening_seconds"));
  priorTotal = 2;
  assert.equal(
    (await readAnalyticsUsage(selection, {}, "release", now)).metrics[0]
      .comparison.percent,
    50,
  );
  incomplete = true;
  assert.equal(
    (await readAnalyticsUsage(selection, {}, "release", now)).metrics[0]
      .comparison,
    null,
  );
});

test("Checks validate the registered response and never follow redirects", async () => {
  const slot = Math.floor(now / probeInterval) * probeInterval;
  const maestro = projectMonitors.find(
    ({ project }) => project === "app-composer",
  );
  const body = {
    status: "up",
    check: "liveness",
    app: "app-composer",
    revision: "deadbeef",
  };
  const result = await probeProject(maestro, slot, async (url, options) => {
    assert.equal(url, maestro.url);
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers["X-Composer-Verification"], "1");
    return Response.json(body);
  });
  assert.equal(result.state, "passed");
  assert.equal(result.revision, "deadbeef");
  const mock = (response) => probeProject(maestro, slot, async () => response);
  assert.equal(
    (await mock(Response.json({ ...body, app: "wrong" }))).state,
    "contract",
  );
  assert.equal(
    (await mock(Response.json({ ...body, extra: "x".repeat(9000) }))).state,
    "contract",
  );
  assert.equal(
    (await mock(Response.redirect("https://example.test"))).state,
    "http",
  );
  assert.equal(
    (
      await mock(
        new Response("<html>Login</html>", {
          headers: { "Content-Type": "text/html" },
        }),
      )
    ).state,
    "contract",
  );
  assert.equal(
    (
      await mock(
        new Response("{bad", {
          headers: { "Content-Type": "application/json" },
        }),
      )
    ).state,
    "contract",
  );
});

test("Missing slots differ from failures and recovery requires adjacent samples", () => {
  const sample = { slot: now, state: "passed", elapsedMs: 110 };
  const failure = { ...sample, state: "http" };
  assert.equal(checkState([], now), "waiting");
  assert.equal(checkState([sample], now + 2 * probeInterval), "stale");
  assert.equal(
    checkState([failure, { ...failure, slot: now - 2 * probeInterval }], now),
    "failed-once",
  );
  assert.equal(
    checkState([failure, { ...failure, slot: now - probeInterval }], now),
    "failing",
  );
  assert.equal(
    checkState([sample, { ...failure, slot: now - probeInterval }], now),
    "recovered",
  );
  assert.deepEqual(checkDay(week.to, [sample, failure]), {
    date: week.to,
    expected: 96,
    passed: 1,
    failed: 1,
    p95Ms: null,
  });
  const dense = Array.from({ length: 20 }, (_, index) => ({
    ...sample,
    elapsedMs: index + 1,
  }));
  assert.equal(checkDay(week.to, dense).p95Ms, 19);
});

test("Migration supports idempotent sampling and preserves history and revision changes", async (t) => {
  t.mock.method(globalThis,"fetch",async()=>new Response(null,{status:503}));
  const sqlite = new DatabaseSync(":memory:");
  try {
    sqlite.exec(
      readFileSync(
        new URL("../migrations/0054_project_checks.sql", import.meta.url),
        "utf8",
      ),
    );
    const add = sqlite.prepare(
      "INSERT INTO composer_project_checks VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(project, slot) DO NOTHING",
    );
    const first = Date.parse(week.to);
    assert.equal(
      add.run("media-studio", first, first, "passed", 200, 21, "aabbccd")
        .changes,
      1,
    );
    assert.equal(
      add.run("media-studio", first, first, "http", 503, 250, null).changes,
      0,
    );
    add.run(
      "media-studio",
      first + probeInterval,
      first + probeInterval,
      "http",
      503,
      30,
      null,
    );
    add.run(
      "media-studio",
      first + 2 * probeInterval,
      first + 2 * probeInterval,
      "passed",
      200,
      24,
      "bbcddaa",
    );
    const db = {
      prepare: (sql) => ({
        bind: (...args) => ({
          all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
        }),
      }),
    };
    const report = await readProjectAnalytics(
      analyticsSelection({ project: "media-studio", ...week }, now),
      { DB: db },
      "release",
      now,
    );
    assert.equal(report.checks.state, "stale");
    assert.equal(report.usage.status, "unavailable");
    assert.equal(report.monitoring.history.expected, 672);
    assert.equal(report.monitoring.history.passed, 2);
    assert.equal(report.monitoring.history.failed, 1);
    assert.equal(
      report.monitoring.history.revisionChanges[0].previous,
      "aabbccd",
    );
    assert.ok(
      report.monitoring.history.revisionChanges[0].url.endsWith(
        "/commit/bbcddaa",
      ),
    );
    assert.equal(report.monitoring.history.days[0].passed, 0);
  } finally {
    sqlite.close();
  }
});

test("Native routes require admin and agent routes require an exact live grant", async (t) => {
  t.mock.method(globalThis,"fetch",async()=>new Response(null,{status:503}));
  let scopes = [analyticsMcpScope];
  let expiresAt = new Date(Date.now() + 60_000).toISOString();
  let enabled = false;
  const workspaceSql = [];
  const db = {
    prepare: (sql) => {
      if (sql.includes("FROM users WHERE") && sql.includes("disabled=0"))
        return {
          bind: (id, role) => ({
            first: async () => enabled && id === "owner" && role === 50 ? { 1: 1 } : null,
          }),
        };
      if (sql.includes("creator_")) workspaceSql.push(sql);
      if (sql.includes("_emdash_api_tokens"))
        return {
          bind: (_hash, owner) => ({
            first: async () =>
              owner === "owner"
                ? {
                    id: "grant",
                    name: "Synthetic",
                    scopes: JSON.stringify(scopes),
                    expiresAt,
                  }
                : null,
          }),
        };
      if (sql.includes("creator_workspaces"))
        return { bind: () => ({ first: async () => null }) };
      return {
        bind: () => ({
          all: async () => ({ results: [] }),
          first: async () => null,
        }),
      };
    },
  };
  const plugin = projectAnalyticsPlugin("fixture", {
    DB: db,
    PUBLIC_ORIGIN: "https://composer.loftwah.com",
  });
  assert.deepEqual(Object.keys(plugin.mcp.tools), [
    "overview",
    "project",
    "workspace",
  ]);
  const call = (
    route,
    {
      owner = "owner",
      role = 50,
      bearer = false,
      input = { ...week, project: "media-studio" },
    } = {},
  ) =>
    plugin.routes[route].handler({
      input,
      user: { id: owner, role },
      request: new Request("https://composer.loftwah.com/_emdash/api/mcp", {
        method: "POST",
        headers: bearer
          ? { Authorization: "Bearer ec_pat_fictional_observability_fixture" }
          : {},
      }),
    });
  assert.equal((await call("project")).schema, "composer.project-analytics/1");
  assert.equal(
    (await call("agentProject", { bearer: true })).schema,
    "composer.project-analytics/1",
  );
  await assert.rejects(
    call("agentWorkspace", {
      bearer: true,
      input: { workspace: "fake-workspace" },
    }),
    /Your account access changed/,
  );
  assert.deepEqual(workspaceSql, []);
  enabled = true;
  await assert.rejects(
    call("agentWorkspace", {
      bearer: true,
      input: { workspace: "fake-workspace" },
    }),
    /This workspace is not yours/,
  );
  assert.deepEqual(workspaceSql, [
    "SELECT role FROM creator_members WHERE workspace_id = ? AND user_id = ?",
  ]);
  await assert.rejects(call("agentProject"), /scoped only/);
  await assert.rejects(call("project", { role: 40 }), /administrator/);
  await assert.rejects(
    call("agentProject", { owner: "different", bearer: true }),
    /scoped only/,
  );
  scopes = [analyticsMcpScope, "admin"];
  await assert.rejects(call("agentProject", { bearer: true }), /scoped only/);
  scopes = [analyticsMcpScope];
  expiresAt = new Date(Date.now() - 1000).toISOString();
  await assert.rejects(call("agentProject", { bearer: true }), /scoped only/);
});

test("Mini-app usage keeps app identity, committed actions and historical gaps", async () => {
  const db = {
    prepare(sql) {
      return {
        bind: () => ({
          all: async () =>
            sql.includes("MIN(day)")
              ? { success: true, results: [{ first_day: "2026-12-02" }] }
              : {
                  success: true,
                  results: [
                    {
                      day: week.to,
                      app: "guestbook",
                      event: "postcard_received",
                      n: 2,
                      composed_n: 1,
                    },
                    {
                      day: week.to,
                      app: "guestbook",
                      event: "app_open",
                      n: 5,
                      composed_n: 3,
                    },
                    {
                      day: week.to,
                      app: "showcase",
                      event: "app_open",
                      n: 7,
                      composed_n: 5,
                    },
                  ],
                },
        }),
      };
    },
  };
  const guestbook = await readAnalyticsUsage(
    analyticsSelection({ project: "guestbook", ...week }, now),
    { DB: db },
    "deadbeef",
    now,
  );
  assert.equal(guestbook.status, "reported");
  assert.deepEqual(
    guestbook.metrics.map(({ key, value }) => [key, value]),
    [
      ["app_opens", 5],
      ["photo_opens", 0],
      ["guest_postcards_received", 2],
    ],
  );
  const postcards = guestbook.metrics.at(-1);
  assert.equal(postcards.quality, "partial");
  assert.equal(postcards.readDays, 2);
  assert.equal(postcards.days[0].value, null);
  assert.equal(postcards.days.at(-2).partial, true);
  assert.equal(postcards.comparison, null);
  const linkarooie = await readAnalyticsUsage(
    analyticsSelection({ project: "linkarooie", ...week }, now),
    { DB: db },
    "deadbeef",
    now,
  );
  assert.equal(linkarooie.metrics[0].value, 7);
  assert.equal(linkarooie.source.revision, "deadbeef");
  assert.equal(linkarooie.publicReport, "/activity/showcase?days=7");
  const historical = await readAnalyticsUsage(
    analyticsSelection(
      {
        project: "guestbook",
        from: "2026-10-01",
        to: "2026-10-07",
      },
      now,
    ),
    { DB: db },
    "deadbeef",
    now,
  );
  assert.equal(historical.status, "no-observations");
  assert.ok(
    historical.metrics.every(
      (metric) => metric.value === null && metric.readDays === 0,
    ),
  );
});

test("coverage cannot upgrade a partial, capped or unreconciled breakdown to exact", async () => {
  const { dailyCoverage } = await import("../src/lib/project-analytics-contract.ts");
  const reading = { value: 0, daily: Array(7).fill(0), quality: "exact", partial: [], capped: [] };
  assert.equal(dailyCoverage(reading), "exact");
  assert.equal(dailyCoverage({ ...reading, value: 1 }), "mismatch");
  assert.equal(dailyCoverage({ ...reading, daily: [null, ...reading.daily.slice(1)] }), "partial");
  assert.equal(dailyCoverage({ ...reading, partial: [0] }), "partial");
  assert.equal(dailyCoverage({ ...reading, capped: [2] }), "capped");
  assert.equal(dailyCoverage({ ...reading, quality: "bounded" }), "bounded");
});

test("owner and scoped agent see the same days and separate current failure, missing history and usage limits", async (t) => {
  const reads = [];
  t.mock.method(globalThis, "fetch", async (target) => {
    const url = new URL(target);
    reads.push(url);
    if (url.origin !== "https://fm.loftwah.com") return new Response(null, { status: 503 });
    return Response.json({
      schema: "woodhouse.portfolio-analytics/1", project: "loftwahfm", timezone: "UTC",
      period: { ...week, days: 7, complete: true }, coverage: { limitations: [] },
      source: { revision: "aabbccdd" }, metrics: [{
        key: "listening_starts", label: "Listening starts", definition: "Starts", unit: "count",
        quality: "bounded", value: 4,
        daily: [{ date: week.from, value: 0 }, { date: week.to, value: 4, capped: true }],
      }],
    });
  });
  const db = {
    prepare(sql) {
      return { bind: (...args) => ({
        args,
        first: async () => sql.includes("_emdash_api_tokens") ? {
          id: "grant", name: "Fixture", expiresAt: new Date(Date.now() + 60000).toISOString(),
          scopes: JSON.stringify([analyticsMcpScope]),
        } : null,
        all: async () => ({ results: [] }),
      }) };
    },
    batch: async statements => statements.map(({ args: [project] }) => ({ results: project === "loftwahfm"
      ? [{ state: "timeout", slot: now, observedAt: now, elapsedMs: 5000 }] : [] })),
  };
  const plugin = projectAnalyticsPlugin("fixture", { DB: db });
  const call = (route, agent) => plugin.routes[route].handler({
    input: week, user: { role: 50, id: "owner" },
    request: new Request("https://composer.loftwah.com/_emdash/api/mcp", {
      headers: agent ? { Authorization: "Bearer ec_pat_fictional_analytics_fixture" } : {},
    }),
  });
  t.mock.method(Date, "now", () => now);
  const native = await call("overview", false);
  const mcp = await call("agentOverview", true);
  assert.deepEqual(native, mcp);
  await assert.rejects(call("overview", true), { status: 403 });
  await assert.rejects(call("agentOverview", false), { status: 403 });
  assert.deepEqual(native.findings.latestFailed, ["loftwahfm"]);
  assert.equal(native.findings.missingOrOverdue.length, projectMonitors.length - 1);
  assert.ok(!native.findings.missingOrOverdue.includes("loftwahfm"));
  assert.ok(native.findings.usageLimits.includes("loftwahfm"));
  const row = JSON.parse(JSON.stringify(native)).projects.find(({ id }) => id === "loftwahfm");
  assert.equal(row.producerRevision, "aabbccdd");
  assert.deepEqual(row.metrics[0].daily, [0, null, null, null, null, null, 4]);
  assert.deepEqual(row.metrics[0].capped, [6]);
  assert.match(row.metrics[0].link, /project=loftwahfm&from=2026-11-27&to=2026-12-03&metric=listening_starts/);
  assert.equal(reads.filter(url => url.origin === "https://fm.loftwah.com").length, 2);
  assert.ok(reads.every(url => url.searchParams.get("from") === week.from));
});
