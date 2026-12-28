import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { migration } from "./helpers/stacks-sqlite.mjs";
import { setTimeout } from "node:timers/promises";
import { manageOverview } from "../src/lib/overview.ts";
import { overviewSources } from "../src/lib/overview-contract.ts";

const workspace = { id: "fixture-workspace", name: "Fixture workspace", role: "owner" };
const target = { account: "fixture-account", environment: "production" };
const user = { id: "fixture-user", role: 50 };
const origin = "https://composer.loftwah.com";
const timestamp = "2026-12-02T00:00:00.000Z";
const dates = { created_at: timestamp, updated_at: timestamp };

function fixture({ role = "owner", finalRole = role, notificationError = false, resourceError = false, onNotifications, onPlatform } = {}) {
  const events = [];
  let pending = 0;
  let peak = 0;
  const releaseInventoryReads = Promise.withResolvers();
  const current = { ...workspace, role };
  const queries = [
    ["m.created_at,w.id LIMIT 1", "workspace", current, "first"],
    ["JOIN creator_workspaces", "workspaces", [current]],
    ["SELECT DISTINCT environment", "environments", []],
    ["SELECT app, COUNT(*)", "apps", [{ app: "guestbook", resources: 1 }]],
    ["SELECT COUNT(*) AS n FROM creator_platform_requests", "platform-check", { n: 0 }, "first"],
    ["FROM creator_platform_requests", "platform", [{ id: "platform-fixture", plan_json: JSON.stringify({ target }), ...dates }]],
    ["FROM creator_workflow_runs", "workflows", [{ id: "workflow-fixture", recipe: "check", source_id: "fixture", ...dates }]],
    ["FROM creator_enquiry_workflow_runs", "receipts", []],
    ["app='guestbook'", "resource-rows", []],
    ["FROM creator_stack_resource_bindings", "resource-bindings", []],
    ["FROM creator_resource_operations", "resource-operations", []],
    ["FROM creator_orders", "orders", []],
    ["FROM creator_enquiry_notification_outbox", "notifications", []],
    ["FROM composer_delivery_runs", "delivery", [{ id: "delivery-fixture", commit_sha: "b".repeat(40), environment: "production", state: "failed", release_performed: 0, verification_performed: 0, ...dates }]],
    ["FROM composer_plugin_trust_watch", "trust-watch", null, "first"],
    ["FROM composer_plugin_trust_reviews", "trust-reviews", []],
    ["SELECT role FROM creator_members", "membership", { role: finalRole }, "first"],
  ];
  const db = {
    prepare(sql) {
      const statement = {
        bind: (...params) => {
          if (sql.includes("FROM creator_platform_requests"))
            onPlatform?.(sql, params);
          if (sql.includes("FROM creator_enquiry_notification_outbox"))
            onNotifications?.(sql, params);
          return statement;
        },
        first: () => execute("first"),
        all: async () => ({ success: true, results: await execute("all") }),
      };
      async function execute(method) {
        const match = queries.find(([fragment, , , shape = "all"]) => sql.includes(fragment) && shape === method);
        assert.ok(match, "Unexpected fixture read: " + sql);
        const [, name, result] = match;
        events.push("start " + name);
        peak = Math.max(peak, ++pending);
        try {
          await setTimeout(10);
          if (resourceError && ["resource-bindings", "resource-operations"].includes(name))
            await releaseInventoryReads.promise;
          if (resourceError && name === "trust-watch") releaseInventoryReads.resolve();
          if (notificationError && name === "notifications") throw Error("Fixture read unavailable");
          if (resourceError && name === "resource-rows") throw Error("Fixture inventory unavailable");
          return result;
        } finally {
          pending--;
          events.push("finish " + name);
        }
      }
      return statement;
    },
  };
  return {
    async read({ action = "list", source, userRole = user.role } = {}) {
      const started = performance.now();
      const result = await manageOverview({
        user: { ...user, role: userRole },
        request: new Request(origin + "/overview"),
        input: { action, ...(source ? { source } : {}) },
      }, {
        DB: db, PUBLIC_ORIGIN: origin,
        RESOURCE_ACCOUNT_ID: target.account, RESOURCE_ENVIRONMENT: target.environment,
      });
      return { result, events, peak, elapsed: Math.round(performance.now() - started) };
    },
  };
}

test("Workspace home overlaps independent reads while preserving source order and timestamp ties", async (t) => {
  const { result, events, peak, elapsed } = await fixture().read();
  t.diagnostic(`Synthetic 10ms reads: ${elapsed}ms end to end, ${peak} peak concurrent reads`);
  assert.equal(result.ok, true);
  assert.deepEqual(result.sources.map(({ id }) => id), overviewSources);
  assert.deepEqual(result.items.map(({ source }) => source), ["platform", "workflows", "delivery"]);
  assert.equal(result.items.every(({ lastObserved }) => lastObserved === timestamp), true);
  assert.deepEqual(events.slice(-2), ["start membership", "finish membership"]);
  assert.equal(peak, 6);
  assert.ok(events.indexOf("start delivery") < events.indexOf("finish platform-check"));
});

test("Workspace home keeps failures distinct from restricted and rechecks workspace access", async () => {
  const { result } = await fixture({ notificationError: true }).read();
  assert.equal(result.ok, true);
  assert.deepEqual(result.sources.map(({ id }) => id), overviewSources);
  assert.equal(result.sources.find(({ id }) => id === "notifications").status, "unavailable");
  assert.equal(result.sources.find(({ id }) => id === "orders").count, 0);

  const { result: rechecked } = await fixture({ notificationError: true }).read({ action: "recheck", source: "notifications" });
  assert.equal(rechecked.ok, false);
  assert.equal(rechecked.code, "UNAVAILABLE");
  const { result: viewer, events } = await fixture({ role: "viewer" }).read({ userRole: 20 });
  assert.equal(viewer.ok, true);
  const restricted = viewer.sources.filter(({ status }) => status === "restricted").map(({ id }) => id);
  assert.deepEqual(restricted, ["orders", "notifications", "delivery", "plugin-trust"]);
  for (const query of ["orders", "notifications", "delivery", "trust-watch", "trust-reviews"]) {
    assert.ok(!events.includes("start " + query));
  }
  const { result: revoked } = await fixture({ finalRole: "viewer" }).read();
  assert.equal(revoked.ok, false);
  assert.equal(revoked.code, "FORBIDDEN");
});

test("a rejected inventory read leaves capacity for the remaining source group", async () => {
  const { result, events, peak } = await fixture({ resourceError: true }).read();
  assert.equal(result.ok, true);
  assert.equal(result.sources.find(({ id }) => id === "resources").status, "unavailable");
  assert.equal(result.sources.find(({ id }) => id === "plugin-trust").status, "checked");
  assert.ok(events.indexOf("start trust-watch") < events.indexOf("finish resource-operations"));
  assert.equal(peak, 6);
});

test("Workspace home checks the latest 30 notifications per ready resource before filtering failures", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of ["0003_stacks.sql", "0006_stack_resources.sql", "0013_enquiry_notifications.sql","0017_inbox_journey.sql"])
    db.exec(migration(file));
  db.prepare("INSERT INTO creator_workspaces(id,name) VALUES(?,?),('other','Other')")
    .run(workspace.id, workspace.name);
  const resource = db.prepare(`INSERT INTO creator_app_resources
    (id,workspace_id,app,account_id,environment,target,state)
    VALUES(?,?,'guestbook',?,?,'fixture',?)`);
  const notification = db.prepare(`INSERT INTO creator_enquiry_notification_outbox
    (id,workspace_id,resource_id,event_id,account_id,environment,target,owner_id,state,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,'owner',?,?,?)`);
  for (const id of ["first", "second", "reserved", "other", "staging", "mismatch"]) {
    const scope = id === "other" ? "other" : workspace.id;
    const environment = id === "staging" ? "staging" : target.environment;
    resource.run(id, scope, target.account, environment, id === "reserved" ? "reserved" : "ready");
    for (let i = 0; i < 31; i++) {
      // All timestamps tie. ID 30 falls outside the window even though it failed.
      const key = id + "-" + String(i).padStart(2, "0");
      notification.run(key, scope, id, key, target.account, environment,
        id === "mismatch" ? "wrong" : "fixture", i >= 29 ? "failed" : "accepted", timestamp, timestamp);
    }
  }
  let query;
  await fixture({ onNotifications(sql, params) { query = { sql, params }; } }).read();
  const { sql, params } = query;
  assert.deepEqual(db.prepare(sql).all(...params).map((row) => row.id), ["first-29", "second-29"]);
  const plan = db.prepare("EXPLAIN QUERY PLAN " + sql).all(...params);
  assert.ok(plan.some(({ detail }) => detail.includes("SEARCH n USING INTEGER PRIMARY KEY")));
});

test("Workspace home checks plans by ID from the latest 50 requests in this workspace", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of ["0003_stacks.sql", "0011_platform_requests.sql"])
    db.exec(migration(file));
  db.prepare("INSERT INTO creator_workspaces(id,name) VALUES(?,?),('other','Other')")
    .run(workspace.id, workspace.name);
  const insert = db.prepare(`INSERT INTO creator_platform_requests
    (id,workspace_id,actor_id,submission_key,request_json,plan_json,plan_digest,
      policy_revision,decision_json,status,created_at,updated_at)
    VALUES(?,?,'owner',?,'{}',?,'digest',1,'{}',?,?,?)`);
  const plan = JSON.stringify({ target });
  for (let i = 0; i < 52; i++) {
    // Tied creation times put request 50 outside the window, even though its plan is invalid.
    const id = String(i).padStart(2, "0");
    const json = i === 50 ? "{" : i === 1 ? JSON.stringify({ target: { ...target, account: "other" } }) : plan;
    insert.run(id, workspace.id, id, json, i === 2 ? "complete" : "needs-attention", timestamp, timestamp);
  }
  insert.run("other-invalid", "other", "a", "{", "needs-attention", "2027-01-01", timestamp);
  insert.run("other-valid", "other", "b", plan, "needs-attention", "2027-01-01", timestamp);
  const reads = [];
  await fixture({ onPlatform(sql, params) { reads.push({ sql, params }); } }).read();
  assert.equal(reads.length, 2);
  const [check, list] = reads;
  const invalid = () => db.prepare(check.sql).get(...check.params).n;
  assert.equal(invalid(), 0);
  const ids = db.prepare(list.sql).all(...list.params).map(row => row.id);
  assert.deepEqual(ids, ["00", ...Array.from({ length: 47 }, (_, i) => String(i + 3).padStart(2, "0"))]);
  for (const { sql, params } of reads) {
    const steps = db.prepare("EXPLAIN QUERY PLAN " + sql).all(...params);
    assert.ok(steps.some(({ detail }) => detail.includes("(id=?)")));
  }
  db.exec("UPDATE creator_platform_requests SET plan_json='{' WHERE id='49'");
  assert.equal(invalid(), 1);
});
