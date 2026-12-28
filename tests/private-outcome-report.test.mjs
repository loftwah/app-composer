import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { migration, sqliteD1, stackSchema } from "./helpers/stacks-sqlite.mjs";

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./build.json" && context.parentURL?.endsWith("/private-outcomes.ts"))
      return { url: "data:application/json,%7B%7D", shortCircuit: true };
    return next(specifier, context);
  },
});
const { privateOutcomeReport, managePrivateOutcomes } = await import("../src/lib/private-outcomes.ts");
hooks.deregister();

test("a selected stack uses retained UTC days without narrowing publication history", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of ["0003_stacks.sql", "0004_stack_publications.sql", "0006_stack_resources.sql", "0009_private_outcomes.sql"])
    db.exec(migration(file));
  db.exec(`
    INSERT INTO creator_workspaces(id,name) VALUES('workspace','Test'),('another','Other');
    INSERT INTO creator_stacks(id,workspace_id,slug,name,draft_json)
      VALUES('chosen','workspace','chosen','Chosen','{}'),
            ('second','workspace','second','Second','{}'),
            ('hidden','another','hidden','Hidden','{}');
    INSERT INTO creator_stack_publications(stack_id,revision,document_json,published_at)
      SELECT id,1,'{"instances":[{"id":"sample"}]}','2024-01-15' FROM creator_stacks;
    INSERT INTO creator_outcome_daily
      SELECT iday, idspace, stack, instance, 'app_open_action', 'touch', 'new_tab', traffic, n
      FROM (SELECT id AS stack,workspace_id AS idspace FROM creator_stacks)
      CROSS JOIN (SELECT '2024-01-15' AS iday, 'sample' AS instance, 'unclassified' AS traffic, 100 AS n
        UNION ALL SELECT '2024-02-29','sample','unclassified',2
        UNION ALL SELECT '2024-02-29','sample','demo',4
        UNION ALL SELECT '2024-02-29','second','unclassified',8
        UNION ALL SELECT '2024-03-01','sample','unclassified',16);
  `);
  const plans = [];
  const adapter = {
    prepare(sql) { return { bind: (...args) => ({ sql, args }) }; },
    batch(statements) {
      return statements.map(({ sql, args }) => {
        plans.push(db.prepare("EXPLAIN QUERY PLAN " + sql).all(...args).map(row => row.detail));
        return { results: db.prepare(sql).all(...args) };
      });
    },
  };
  const report = options => privateOutcomeReport(adapter, "workspace", {
    action: "report", days: "30", end: "yesterday", ...options,
  }, new Date("2024-03-01T00:00:00Z"));
  const chosen = await report({ stack: "chosen", instance: "sample" });
  for (const index of [0, 1, 3])
    assert.ok(plans[index].some(detail => detail.includes("workspace_id=? AND day=? AND stack_id=?")));
  const opens = result => result.metrics.find(metric => metric.key === "app_open_action");
  assert.equal(opens(chosen).value, 2);
  assert.equal(opens(chosen).firstObserved, "2024-02-29");
  assert.equal(chosen.metrics.find(metric => metric.key === "retained_snapshots").previous, 1);
  assert.deepEqual(chosen.targets.map(row => row.n), [2]);
  assert.equal(opens(await report({ stack: "chosen", traffic: "all" })).value, 14);
  assert.equal(opens(await report({ stack: "hidden" })).value, null);
  assert.equal(opens(await report({})).value, 20);
});

test("private app outcomes and exports keep account, workspace, stack and instance scope through response", async t => {
  let disable = false;
  const db = sqliteD1({
    schema: stackSchema() + migration("0008_workspace_access.sql") + `
      CREATE TABLE users(id TEXT PRIMARY KEY, role INTEGER, disabled INTEGER);
      INSERT INTO users VALUES('creator-a',20,0),('creator-b',20,0);
      INSERT INTO creator_workspaces(id,name) VALUES('team-a','River'),('team-b','Ocean');
      INSERT INTO creator_members(workspace_id,user_id,role) VALUES('team-a','creator-a','owner'),('team-b','creator-b','owner');
      INSERT INTO creator_stacks(id,workspace_id,slug,name,draft_json) VALUES('stack-a','team-a','river-a','River','{}'),('stack-b','team-b','ocean-b','Ocean','{}');
      INSERT INTO creator_outcome_daily SELECT date('now'),workspace_id,id,'sample','app_open_action','touch','new_tab','demo',CASE WHEN id='stack-a' THEN 3 ELSE 86 END FROM creator_stacks;
      INSERT INTO creator_outcome_daily VALUES(date('now'),'team-a','stack-a','second','app_open_action','touch','new_tab','demo',22);
    `,
    afterBatch: async () => {
      if (disable) await db.prepare("UPDATE users SET disabled=1 WHERE id='creator-a'").run();
    },
  });
  t.after(db.cleanup);
  const origin = "https://composer.loftwah.com";
  const read = (actor, input = {}, agent = false) => {
    const filters = { workspace: "team-a", stack: "stack-a", instance: "sample", traffic: "demo", end: "today", ...input };
    return managePrivateOutcomes({
      user: { id: actor, role: 20 }, request: new Request(origin + "/_emdash/api/plugins/composer-stacks/outcomesRead"),
      input: { action: "export", ...filters },
    }, { DB: db, PUBLIC_ORIGIN: origin }, agent ? filters : undefined);
  };
  for (const agent of [false, true]) {
    const allowed = await read("creator-a", {}, agent);
    assert.equal(allowed.ok, true, JSON.stringify(allowed));
    assert.equal(allowed.export.metrics.find(m => m.key === "app_open_action").value, 3);
    assert.equal((await read("creator-b", {}, agent)).code, "FORBIDDEN");
    assert.equal((await read("creator-a", {stack:"stack-b"}, agent)).code, "NOT_FOUND");
    assert.equal((await read("creator-a", {actor:"creator-b"}, agent)).code, "INVALID");
  }
  disable = true;
  const late = await read("creator-a");
  assert.equal(late.code, "FORBIDDEN");
  assert.equal(late.export, undefined);
  assert.equal((await read("creator-a", {}, true)).code, "FORBIDDEN");
});
