import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture, user, origin } from "./helpers/resource-fixture.mjs";
import { workspaceForUser } from "../src/lib/stacks.mjs";
import {
  assignServiceOwnership,
  readServiceOwnership,
  manageServiceOwnership,
  serviceOwnershipGuard,
} from "../src/lib/service-ownership.ts";

const owner = user.id,
  deputy = "fictional-deputy",
  editor = "fictional-programmer";
const resource = "resource:book",
  grant = "grant:preview-a";
async function setup(t) {
  const f = fixture();
  t.after(() => f.close());
  const { db, sqlite } = f;
  for (const file of [
    "0008_workspace_access",
    "0012_workflows",
    "0016_agent_proposals",
    "0018_agent_grant_connections",
    "0062_service_ownership",
  ])
    sqlite.exec(
      readFileSync(
        new URL("../migrations/" + file + ".sql", import.meta.url),
        "utf8",
      ),
    );
  const { id: workspace } = await workspaceForUser(db, user);
  const run = (sql, ...args) => sqlite.prepare(sql).run(...args);
  const read = (id = owner) => readServiceOwnership(db, id, workspace);
  const other = "another-space";
  run(
    "INSERT INTO creator_workspaces(id,name) VALUES(?,?)",
    other,
    "Private team",
  );
  run(
    "INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,'owner')",
    other,
    "other-owner",
  );
  const add = (id, space, account, env) =>
    run(
      "INSERT INTO creator_app_resources(id,workspace_id,app,account_id,environment,target,state) VALUES(?,?,'guestbook',?,?,?,'ready')",
      id,
      space,
      account,
      env,
      origin + "/guestbook",
    );
  add("book", workspace, "prod-1", "production");
  add("hidden", other, "private-account", "production");
  run(
    "INSERT INTO creator_stacks(id,workspace_id,slug,name,status,draft_json) VALUES ('trail01',?,'trail','Trail','draft','{}')",
    workspace,
  );
  run(
    "INSERT INTO creator_stack_resource_bindings VALUES('trail01','book1','book','shared')",
  );
  run(
    `INSERT INTO creator_agent_grants
    (id,workspace_id,app,environment_id,environment_kind,account_id,role_pack,agent_id,agent_name,owner_id,owner_name,fallback_id,fallback_name,issued_by,issued_at,expires_at)
    VALUES ('preview-a',?,'showcase','preview-1','preview','test-1','qa','agent:fiction','QA agent',?,'Fictional creator',?,'Duty officer','owner','2026-01-01','2099-01-01')`,
    workspace,
    owner,
    deputy,
  );
  const scope = {
    workspace,
    grant: "preview-a",
    app: "showcase",
    account: "test-1",
    environment: "preview-1",
    kind: "preview",
  };
  function team() {
    for (const [id, role] of [
      [editor, "editor"],
      [deputy, "viewer"],
    ])
      run(
        "INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,?)",
        workspace,
        id,
        role,
      );
    run(
      "UPDATE creator_workspaces SET access_revision=2 WHERE id=?",
      workspace,
    );
  }
  async function command(id = grant, patch = {}) {
    const view = await read();
    const { version, evidence } = view.services.find((s) => s.id === id);
    return {
      action: "assign",
      workspace,
      id,
      accessRevision: view.accessRevision,
      version,
      evidence,
      reason: "Duty handover",
      assignment: {
        primary: owner,
        deputy,
        team: "Trail",
        escalation: "Contact the duty officer",
        lifecycle: "active",
        dependencies: [],
        ...patch,
      },
    };
  }
  const assign = async (id, patch) =>
    assignServiceOwnership(db, owner, await command(id, patch));
  const route = (
    input,
    actor = user,
    method = "GET",
    suffix = "",
    headers = { Origin: origin, "X-EmDash-Request": "1" },
  ) =>
    manageServiceOwnership(
      {
        user: actor,
        input,
        request: new Request(origin + "/service" + suffix, { method, headers }),
      },
      { DB: db, PUBLIC_ORIGIN: origin },
    );
  return {
    db,
    scope,
    read,
    team,
    route,
    run,
    workspace,
    assign,
    command,
    add,
    other,
  };
}

test("personal default uses existing human membership and real targets only", async (t) => {
  const { db, read, scope, route, workspace, run } = await setup(t);
  const view = await read();
  assert.equal(view.services.length, 2);
  assert.ok(
    view.services.every(
      (s) => s.status === "individual" && s.assignment.primary === owner,
    ),
  );
  assert.deepEqual(view.services.find((s) => s.id === resource).bindings, [
    "trail / book1",
  ]);
  assert.equal((await route({ action: "list" })).workspace, workspace);
  assert.equal((await serviceOwnershipGuard(db, scope)).version, 0);
  run("DELETE FROM creator_personal_workspaces");
  assert.ok((await read()).services.every((s) => s.status === "orphan"));
  await assert.rejects(serviceOwnershipGuard(db, scope), {
    code: "OWNERSHIP_HOLD",
  });
});

test("only current creator members see the selected workspace and only owners assign", async (t) => {
  const { team, route, workspace, command, run, other } = await setup(t);
  team();
  const view = { action: "list", workspace };
  const save = await command();
  for (const id of [editor, deputy]) {
    const actor = { ...user, id };
    const data = await route(view, actor);
    assert.ok(data.ok);
    assert.doesNotMatch(JSON.stringify(data), /private-account|other-owner/);
    assert.equal((await route(save, actor, "POST")).code, "FORBIDDEN");
  }
  assert.equal((await route(view, { ...user, role: 10 })).code, "FORBIDDEN");
  assert.equal((await route({ ...view, workspace: other })).code, "FORBIDDEN");
  for (const suffix of [
    "?action=list&action=list",
    "?workspace=" + workspace + "&workspace=" + other,
    "?workspace=" + other,
    "?extra=x",
  ])
    assert.equal((await route(view, user, "GET", suffix)).code, "INVALID");
  assert.equal(
    (await route(save, user, "POST", "?workspace=" + workspace)).code,
    "INVALID",
  );
  for (const headers of [
    { Origin: origin },
    { Origin: "https://example.org", "X-EmDash-Request": "1" },
    {},
  ])
    assert.equal(
      (await route(save, user, "POST", "", headers)).code,
      "FORBIDDEN",
    );
  assert.ok((await route(save, user, "POST")).ok);
  assert.equal((await route(save, user, "POST")).code, "CONFLICT");
  run("DELETE FROM creator_members WHERE user_id=?", deputy);
  assert.equal((await route(view, { ...user, id: deputy })).code, "FORBIDDEN");
  assert.equal(
    (await route(view)).services.find((s) => s.id === grant).status,
    "orphan",
  );
});

test("team links, separate accounts and releases survive handover, retirement and preview cleanup", async (t) => {
  const { team, read, assign, run, workspace, add, db, scope } = await setup(t);
  team();
  assert.ok((await read()).services.every((s) => s.status === "orphan"));
  await assign(resource, {
    primary: editor,
    team: "Books",
    criticality: "high",
  });
  await assign(grant, {
    team: "Shows",
    dependencies: [resource],
    uncertainty: "Queue beyond the worker unconfirmed.",
  });
  assert.equal((await serviceOwnershipGuard(db, scope)).primary, owner);
  run("UPDATE creator_app_resources SET version=version+1 WHERE id='book'");
  const book = async () =>
    (await read()).services.find((s) => s.id === resource);
  assert.equal((await book()).status, "current");
  await assign(resource, { primary: deputy, deputy: editor, team: "Books" });
  assert.equal((await book()).history[1].assignment.primary, editor);
  assert.equal((await read(deputy)).role, "viewer");
  run("UPDATE creator_app_resources SET state='unknown' WHERE id='book'");
  assert.equal((await book()).status, "disconnected");
  run("UPDATE creator_app_resources SET state='ready' WHERE id='book'");
  add("book-2", workspace, "prod-2", "production");
  await assign("resource:book-2", { team: "Books", dependencies: [resource] });
  await assign(resource, { team: "Books", lifecycle: "retired" });
  assert.equal((await book()).status, "retired");
  run("DELETE FROM creator_agent_grants");
  const removed = (await read()).services.find((s) => s.id === grant);
  assert.equal(removed.status, "disconnected");
  assert.deepEqual(removed.assignment.dependencies, [resource]);
  assert.throws(
    () => run("DELETE FROM creator_service_ownership"),
    /append-only/,
  );
  assert.throws(
    () => run("UPDATE creator_service_ownership SET reason='edited'"),
    /append-only/,
  );
});

test("reject stale target, conflicting grant, forged dependency, non-members and unsafe runbook", async (t) => {
  const { team, db, assign, read, run, command, scope } = await setup(t);
  team();
  for (const patch of [
    { primary: "agent:fiction" },
    { primary: "other-owner" },
    { primary: deputy },
    { deputy: null },
    { dependencies: [grant] },
    { dependencies: ["resource:hidden"] },
    { dependencies: [resource, resource] },
    { runbook: "https://user:secret@example.com/book" },
    { runbook: "javascript:void(0)" },
    { runbook: "https://example.com/?private=1" },
    { role: "owner" },
  ])
    await assert.rejects(assign(grant, patch), { code: "INVALID" });
  await assert.rejects(assign(grant, { primary: editor }), {
    code: "OWNERSHIP_HOLD",
  });
  await assign(grant, {
    lifecycle: "conflict",
    runbook: "https://example.org/on-call",
  });
  await assert.rejects(serviceOwnershipGuard(db, scope), {
    code: "OWNERSHIP_HOLD",
  });
  await assign(grant);
  const stale = await command();
  run("UPDATE creator_agent_grants SET account_id='changed'");
  await assert.rejects(assignServiceOwnership(db, owner, stale), {
    code: "CONFLICT",
  });
  const service = (await read()).services.find((s) => s.id === grant);
  assert.equal(service.status, "conflict");
  for (const account of ["changed", scope.account])
    await assert.rejects(serviceOwnershipGuard(db, { ...scope, account }), {
      code: "OWNERSHIP_HOLD",
    });
});

test("transferring a source preserves only the former workspace's own history", async (t) => {
  const { team, db, assign, read, run, other, command, scope } = await setup(t);
  team();
  await assign(resource);
  await assign(grant, { dependencies: [resource] });
  const save = await command();
  run(
    "UPDATE creator_agent_grants SET workspace_id=?,account_id='other-account',owner_id='other-owner'",
    other,
  );
  run(
    "UPDATE creator_app_resources SET workspace_id=?,account_id='other-account' WHERE id='book'",
    other,
  );
  const former = await read();
  assert.ok(
    former.services.every((s) => s.state === "removed" && !s.bindings.length),
  );
  assert.doesNotMatch(JSON.stringify(former), /other-account|other-owner/);
  const receiving = await readServiceOwnership(db, "other-owner", other);
  assert.ok(
    receiving.services.every((s) => s.version === 0 && !s.bindings.length),
  );
  assert.doesNotMatch(JSON.stringify(receiving), /Duty handover|Trail|trail01/);
  await assert.rejects(assignServiceOwnership(db, owner, save), {
    code: "CONFLICT",
  });
  await assert.rejects(serviceOwnershipGuard(db, scope), {
    code: "OWNERSHIP_HOLD",
  });
});

test("a concurrent access change or dependency move prevents the assignment write", async (t) => {
  const { team, db, command, run, read } = await setup(t);
  team();
  const save = await command(grant, { dependencies: [resource] });
  for (const change of [
    "UPDATE creator_app_resources SET state='unknown' WHERE id='book'",
    "UPDATE creator_app_resources SET account_id='changed' WHERE id='book'",
    "DELETE FROM creator_members WHERE user_id='fictional-deputy'",
  ]) {
    const racing = {
      ...db,
      prepare(sql) {
        if (sql.startsWith("INSERT INTO creator_service_ownership"))
          run(change);
        return db.prepare(sql);
      },
    };
    await assert.rejects(assignServiceOwnership(racing, owner, save), {
      code: "CONFLICT",
    });
    assert.ok((await read()).services.every((s) => s.version === 0));
  }
});

test("atomic review guard fails closed even if the prior read succeeded", async (t) => {
  for (const change of [
    "DELETE FROM creator_members WHERE user_id='fictional-deputy'",
    "UPDATE creator_members SET role='viewer' WHERE role='owner'",
    "UPDATE creator_agent_grants SET revoked_at=CURRENT_TIMESTAMP",
    "UPDATE creator_agent_grants SET environment_id='alien'",
    "UPDATE creator_agent_grants SET agent_id='changed'",
    "UPDATE creator_agent_grants SET fallback_id='fictional-programmer'",
    "UPDATE creator_workspaces SET access_revision=3",
    "reassign",
  ]) {
    const { team, db, assign, scope, run } = await setup(t);
    team();
    await assign(grant);
    const guard = await serviceOwnershipGuard(db, scope);
    const accepts = () =>
      db
        .prepare("SELECT 1 AS ok WHERE " + guard.sql)
        .bind(...guard.bindings)
        .first();
    assert.ok(await accepts());
    if (change === "reassign") await assign(grant, { team: "New team" });
    else run(change);
    assert.equal(await accepts(), null, change);
  }
});

test("published stack relationships, workflow scope and release history survive pauses and retirement", async (t) => {
  const { team, read, assign, run, workspace, other } = await setup(t);
  const stack = "stack:trail01",
    workflow = "workflow:release-summary";
  const publication = (revision) => {
    const snapshot = JSON.stringify({
      instances: [
        { app: "guestbook", id: "book1", resource: { id: "book" } },
        { app: "guestbook", id: "other", resource: { id: "hidden" } },
        {
          app: "guestbook",
          id: "not-visible",
          visible: false,
          resource: { id: "next-book" },
        },
      ],
    });
    run(
      "INSERT INTO creator_stack_publications(stack_id,revision,document_json) VALUES ('trail01',?,?)",
      revision,
      snapshot,
    );
    run(
      "UPDATE creator_stacks SET published_json=?, published_revision=?, status='published' WHERE id='trail01'",
      snapshot,
      revision,
    );
  };
  publication(1);
  run(
    "INSERT INTO creator_app_resources(id,workspace_id,app,account_id,environment,target,state) VALUES('next-book',?,'guestbook','prod-1','production','https://example.test/draft','ready')",
    workspace,
  );
  run(
    "UPDATE creator_stack_resource_bindings SET resource_id='next-book' WHERE stack_id='trail01'",
  );
  for (const space of [workspace, other])
    run(
      "INSERT INTO creator_workflow_recipes(workspace_id,recipe,name,enabled,account_id,environment,updated_by) VALUES (?,'release-summary','Never expose this task',1,?,'production','fictional')",
      space,
      space === other ? "other-account" : "prod-1",
    );
  const find = async (id) => (await read()).services.find((s) => s.id === id);
  assert.equal((await find(workflow)).status, "individual");
  assert.equal((await find(stack)).account, "");
  assert.equal((await find(stack)).observedRevision, 1);
  assert.deepEqual((await find(stack)).bound, [resource]);
  assert.doesNotMatch(
    JSON.stringify(await read()),
    /other-account|Never expose/,
  );
  team();
  assert.equal((await find(stack)).status, "orphan");
  await assign(stack, { team: "Publishing", dependencies: [workflow] });
  await assign(workflow, { team: "Reports" });
  await assign(resource, { team: "Guest services" });
  const { incidentContacts } = await import("../src/lib/ownership-incident.ts");
  const routes = incidentContacts(await read(), stack);
  assert.deepEqual(
    routes.map((r) => r.team),
    ["Publishing", "Reports", "Guest services"],
  );
  assert.equal(incidentContacts(await read(), resource).at(-1).id, stack);
  publication(2);
  assert.equal((await find(stack)).status, "current");
  assert.equal((await find(stack)).observedRevision, 2);
  run(
    "UPDATE creator_workflow_recipes SET enabled=0 WHERE workspace_id=?",
    workspace,
  );
  assert.equal((await find(workflow)).status, "disconnected");
  run(
    "UPDATE creator_workflow_recipes SET enabled=1, account_id='next' WHERE workspace_id=?",
    workspace,
  );
  assert.equal((await find(workflow)).status, "conflict");
  await assign(workflow, { team: "Reports" });
  assert.match((await find(workflow)).history[1].evidence, /prod-1/);
  run("UPDATE creator_stacks SET status='archived'");
  assert.equal((await find(stack)).status, "retired");
  assert.deepEqual((await find(stack)).bound, []);
  assert.equal((await find(resource)).status, "current");
  run("DELETE FROM creator_workflow_recipes WHERE workspace_id=?", workspace);
  assert.equal((await find(workflow)).state, "removed");
  assert.equal((await find(workflow)).history.length, 2);
});

test("a preview handover pins both accounts and requires a current source in the same workspace", async (t) => {
  const { team, read, assign, run, db, command } = await setup(t);
  team();
  await assign(grant);
  const source = (await read()).services.find((s) => s.id === grant);
  const handover = {
    id: grant,
    version: source.version,
    evidence: source.evidence,
  };
  await assert.rejects(
    assign(resource, { handover: { ...handover, id: "resource:hidden" } }),
    { code: "CONFLICT" },
  );
  await assert.rejects(assign(resource, { handover, primary: editor }), {
    code: "INVALID",
  });
  const save = await command(resource, { handover });
  const racing = {
    ...db,
    prepare(sql) {
      if (sql.startsWith("INSERT INTO creator_service_ownership"))
        run("UPDATE creator_agent_grants SET revoked_at=CURRENT_TIMESTAMP");
      return db.prepare(sql);
    },
  };
  await assert.rejects(assignServiceOwnership(racing, owner, save), {
    code: "CONFLICT",
  });
  run("UPDATE creator_agent_grants SET revoked_at=NULL");
  await assign(grant, { purpose: "Second review" });
  await assert.rejects(assignServiceOwnership(db, owner, save), {
    code: "CONFLICT",
  });
  await assign(resource, { handover: { ...handover, version: 2 } });
  run("DELETE FROM creator_agent_grants");
  const record = (await read()).services.find((s) => s.id === resource);
  assert.equal(record.status, "current");
  assert.equal(record.account, "prod-1");
  assert.match(record.history[0].assignment.handover.evidence, /test-1/);
  assert.equal(record.history[0].assignment.handover.version, 2);
});

test("a simultaneous handover or target replacement cannot silently redirect copied responsibility", async (t) => {
  for (const mutate of [
    "UPDATE creator_app_resources SET target='https://example.test/new' WHERE id='book'",
    "UPDATE creator_app_resources SET state='unknown' WHERE id='book'",
    "INSERT INTO creator_service_ownership SELECT workspace_id, service_id, version+1, evidence, assignment, actor, 'Changed', recorded_at FROM creator_service_ownership",
    "UPDATE creator_agent_grants SET account_id='another-account'",
  ]) {
    const { team, read, assign, command, db, run } = await setup(t);
    team();
    await assign(resource);
    const { id, version, evidence } = (await read()).services.find(
      (s) => s.id === resource,
    );
    const save = await command(grant, { handover: { id, version, evidence } });
    const race = {
      ...db,
      prepare(sql) {
        if (sql.startsWith("INSERT INTO creator_service_ownership"))
          run(mutate);
        return db.prepare(sql);
      },
    };
    await assert.rejects(assignServiceOwnership(race, owner, save), {
      code: "CONFLICT",
    });
    assert.equal(
      (await read()).services.find((s) => s.id === grant).version,
      0,
    );
  }
});

test("manual dependencies cannot pin a grant revoked during the assignment", async (t) => {
  const { team, command, db, run, read } = await setup(t);
  team();
  const save = await command(resource, { dependencies: [grant] });
  const race = {
    ...db,
    prepare(sql) {
      if (sql.startsWith("INSERT INTO creator_service_ownership"))
        run("UPDATE creator_agent_grants SET revoked_at=CURRENT_TIMESTAMP");
      return db.prepare(sql);
    },
  };
  await assert.rejects(assignServiceOwnership(race, owner, save), {
    code: "CONFLICT",
  });
  assert.equal(
    (await read()).services.find((s) => s.id === resource).version,
    0,
  );
});
