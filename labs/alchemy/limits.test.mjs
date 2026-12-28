import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { stackSchema } from "../../tests/helpers/stacks-sqlite.mjs";
import { inspect, localBinding, reviewedFile } from "./inspect.mjs";

const spec = JSON.parse(reviewedFile("intent.json"));
test("inspection binds only the reviewed templates and two local stages", () => {
  assert.deepEqual(inspect(spec), spec);
  const { main, d1_databases } = JSON.parse(
    reviewedFile("wrangler.json.fixture"),
  );
  assert.equal(main, "worker.ts");
  assert.equal(d1_databases[0].binding, "DB");
  const source = String(reviewedFile("alchemy.run.ts.fixture"));
  assert.match(source, /state: Alchemy.localState\(\)/);
  assert.doesNotMatch(source, /Cloudflare\.state\(/);
  assert.throws(() => reviewedFile("../customer.ts"));
  for (const command of [
    "--adopt",
    "destroy",
    "--yes",
    "--config",
    "--env-file",
    "deploy",
    "state bootstrap",
  ]) {
    assert.throws(() => inspect(spec, [command]), /reviewed local/);
  }
});

for (const [name, patch] of Object.entries({
  "unknown profile": { profile: "default" },
  "wrong account": { account: "other" },
  "unknown workspace": { workspace: "someone-else" },
  "unmanaged resource": { resources: ["existing-db", "Queue"] },
  "hidden state bootstrap": { state: "Cloudflare.state()" },
  "shared production environment": {
    environments: [{ ...spec.environments[0], kind: "production" }],
  },
  "stale approval": { approval: { source: "old", expires: "2020-01-01" } },
  "untrusted executable spec": { main: "globalThis.__importRan=true" },
  adoption: { adopt: true },
  destruction: { destroy: true },
}))
  test("local replay refuses " + name, () => {
    assert.throws(() => inspect({ ...spec, ...patch }), /reviewed local/);
    assert.equal(globalThis.__importRan, undefined);
  });

test("a partial or interrupted local provider result cannot authorize any D1 request", () => {
  const databaseId = "dev:11111111-1111-1111-1111-111111111111";
  const base = {
    providerMode: "local",
    status: "created",
    attr: { accountId: spec.account },
  };
  const db = {
    ...base,
    resourceType: "Cloudflare.D1Database",
    attr: { ...base.attr, databaseId },
  };
  const worker = {
    ...base,
    resourceType: "Cloudflare.Worker",
    bindings: [
      {
        sid: "DB",
        data: { bindings: [{ type: "d1", name: "DB", databaseId }] },
      },
    ],
  };
  assert.equal(localBinding(db, worker), databaseId);
  for (const pair of [
    [db, undefined],
    [undefined, worker],
    [db, { ...worker, status: "failed" }],
    [{ ...db, status: "creating" }, worker],
    [db, { ...worker, providerMode: "live" }],
    [db, { ...worker, attr: { accountId: "other" } }],
    [db, { ...worker, bindings: [] }],
    [{ ...db, attr: { ...db.attr, databaseId: "prod" } }, worker],
    [db, worker, "dev:22222222-2222-2222-2222-222222222222"],
  ])
    assert.throws(() => localBinding(...pair), /Stop and reconcile/);
});

test("the real resource schema refuses a Worker disguised as an app and blocks retries of uncertain effects", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(stackSchema());
    db.exec(
      "INSERT INTO creator_workspaces(id,name) VALUES('local-fixture','Fictional')",
    );
    const add = db.prepare(
      "INSERT INTO creator_app_resources (id,workspace_id,app,account_id,environment,target) VALUES ('local-book','local-fixture',?,?,'preview-01','https://example.test')",
    );
    assert.throws(
      () => add.run(spec.app, spec.account),
      /CHECK constraint failed/,
    );
    add.run("guestbook", spec.account);
    const reserve = db.prepare(
      "INSERT INTO creator_resource_operations (id,resource_id,stack_id,instance_id,action,state,source_revision,request_json) VALUES (?,'local-book','stack','instance','stage','pending','fixture','{}')",
    );
    reserve.run("original");
    assert.throws(() => reserve.run("interrupted-retry"), /UNIQUE constraint/);
    db.exec(
      "UPDATE creator_resource_operations SET state='unknown' WHERE id='original'",
    );
    assert.throws(() => reserve.run("lost-ack-retry"), /UNIQUE constraint/);
    db.exec(
      "UPDATE creator_resource_operations SET state='confirmed' WHERE id='original'",
    );
    assert.throws(() => reserve.run("original"), /UNIQUE constraint/);
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM creator_resource_operations").get()
        .n,
      1,
    );
  } finally {
    db.close();
  }
});
