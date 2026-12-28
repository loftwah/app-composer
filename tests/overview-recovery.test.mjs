import test from "node:test";
import assert from "node:assert/strict";
import {
  fixture,
  saved,
  user,
  instance,
  origin,
} from "./helpers/resource-fixture.mjs";
import { workspaceForUser } from "../src/lib/stacks.mjs";
import {
  applyStackResources,
  reconcileStackResources,
} from "../src/lib/stack-resources.ts";
import { manageMaintenance } from "../src/lib/creator-maintenance.ts";
import {
  reviewSelection,
  reviewPackets,
} from "../src/lib/maintenance-review.ts";
import {
  maintenanceAddress,
  readEnquiryReceipts,
  publicationLinks,
} from "../src/lib/overview-recovery.ts";
async function book(t) {
  const f = fixture();
  t.after(() => f.close());
  const { id: workspace } = await workspaceForUser(f.db, user);
  const instanceId = "fictional-book";
  const stack = await saved(f, workspace, "Fictional enquiry book", [
    instance(instanceId, "Test book"),
  ]);
  const result = await applyStackResources(
    f.db,
    user.id,
    workspace,
    stack.id,
    stack.revision,
    f.runtime,
  );
  const id = result.resources[0].resource;
  const input = {
    action: "check",
    stack: stack.id,
    instance: instanceId,
    expectedResource: id,
    expectedEnvironment: "production",
    workspace,
    expectedRevision: result.stack.revision,
  };
  const read = (patch = {}) =>
    manageMaintenance(
      { user, request: new Request(origin), input: { ...input, ...patch } },
      f.runtime,
    );
  return { f, read, input, id, workspace };
}
test("a saved link pins its workspace, stack, resource and environment without substituting another app", async (t) => {
  const { f, read, input, id, workspace } = await book(t);
  const url = new URL(
    maintenanceAddress(
      { id },
      { stackId: input.stack, instanceId: input.instance },
      workspace,
      "production",
    ),
    origin,
  );
  assert.equal(reviewSelection(url.search).resource, id);
  for (const invalid of [
    url.search + "&instance=" + input.instance,
    url.search.replace("guestbook", "other"),
    url.search.replace("resource=", "omit="),
  ])
    assert.throws(() => reviewSelection(invalid));
  assert.equal((await read()).check.outcome, "matched");
  for (const patch of [
    { expectedEnvironment: "preview" },
    { expectedResource: "another-book" },
    { expectedRevision: 1 },
  ])
    assert.equal((await read(patch)).code, "CONFLICT");
  f.sqlite.exec("UPDATE creator_stacks SET status='archived'");
  assert.equal((await read()).code, "CONFLICT");
});
test("a concurrent outstanding operation cannot pass an otherwise matching live probe", async (t) => {
  const { f, read } = await book(t);
  const fetch = f.app.fetch;
  let inserted = false;
  f.app.fetch = async (req) => {
    const response = await fetch(req);
    if (!inserted) {
      inserted = true;
      f.sqlite.exec(
        "INSERT INTO creator_resource_operations(id,resource_id,stack_id,instance_id,action,state,source_revision,request_json) SELECT 'waiting',resource_id,stack_id,instance_id,action,'pending',source_revision,request_json FROM creator_resource_operations LIMIT 1",
      );
    }
    return response;
  };
  assert.equal((await read()).code, "CONFLICT");
  assert(inserted);
  assert.equal((await read()).check.outcome, "pending");
  assert.equal((await read({ action: "export" })).code, "CONFLICT");
});
test("the existing recovery checks Guestbook again and keeps the document intact", async (t) => {
  const { f, read, workspace, input, id } = await book(t);
  const state = () =>
    f.sqlite
      .prepare("SELECT draft_json,published_json FROM creator_stacks")
      .get();
  const before = state(),
    writes = f.app.writes.length;
  f.app.resources.get(id).version++;
  assert.equal((await read()).check.outcome, "stale");
  const result = await reconcileStackResources(
    f.db,
    user.id,
    workspace,
    input.stack,
    input.expectedRevision,
    f.runtime,
  );
  assert.equal(result.outcome, "applied");
  assert.deepEqual(state(), before);
  assert.equal(f.app.writes.length, writes);
  assert.equal((await read()).code, "CONFLICT");
  assert.equal(
    (await read({ expectedRevision: result.stack.revision })).check.outcome,
    "matched",
  );
});
test("receipts expose only scoped event coordinates, including an unlinked legacy receipt", async (t) => {
  const { f, id, workspace } = await book(t);
  f.sqlite.exec(
    "CREATE TABLE creator_enquiry_workflow_runs AS SELECT 1 id,id resource_id,workspace_id,account_id,environment,target,NULL item_id,'2026-12-28T02:00:00.000Z' created_at,'fictional private content' brief FROM creator_app_resources",
  );
  const { account_id } = f.sqlite
    .prepare("SELECT account_id FROM creator_app_resources")
    .get();
  const load = () =>
    readEnquiryReceipts(f.db, workspace, account_id, "production");
  assert.deepEqual(await load(), [
    { item: null, resource: id, at: "2026-12-28T02:00:00.000Z" },
  ]);
  for (const key of ["account_id", "target", "environment", "workspace_id"]) {
    f.sqlite.exec(
      "SAVEPOINT isolated; UPDATE creator_enquiry_workflow_runs SET " +
        key +
        "='another'",
    );
    assert.deepEqual(await load(), []);
    f.sqlite.exec("ROLLBACK TO isolated; RELEASE isolated");
  }
  f.sqlite.exec("UPDATE creator_app_resources SET state='reserved'");
  assert.deepEqual(await load(), []);
});
test("a current owner's review request requires the same preview grant and omits private fields", () => {
  const now = Date.now(),
    workspace = "fixture-space";
  const check = {
    checkedAt: new Date(now).toISOString(),
    stack: "stack-a",
    instance: "the-book",
    resource: "the-item",
    revision: 1,
    expected: {
      environment: "fixture-preview",
      account: "test-account",
      source: "f".repeat(40),
      version: 3,
      configuration: { title: "private-data" },
    },
    outcome: "unavailable",
  };
  const grant = {
    workspace,
    id: "agent-grant",
    agent: { name: "Reader" },
    owner: { id: "owner" },
    environment: {
      id: check.expected.environment,
      account: check.expected.account,
      kind: "preview",
    },
    app: "guestbook",
    expiresAt: new Date(now + 600000).toISOString(),
    connection: { issued: true, token: "private-data" },
    state: "active",
  };
  const read = (g = {}, c = {}, s = {}, at = now) =>
    reviewPackets(
      {
        grants: [{ ...grant, ...g }],
        workspace: { id: workspace, role: "owner" },
        self: "owner",
        ...s,
      },
      workspace,
      { ...check, ...c },
      at,
    );
  const [result] = read();
  assert(!result.packet.includes("private-data"));
  assert.equal(
    JSON.parse(result.packet).brief.evidence[0].kind,
    "connection-check",
  );
  for (const patch of [
    { app: "another" },
    { owner: { id: "different" } },
    { connection: { issued: false } },
    { workspace: "another" },
    { revokedAt: "today" },
    { state: "revoked" },
    { expiresAt: "bad" },
    { expiresAt: new Date(now).toISOString() },
    ...[{ account: "other" }, { id: "other" }, { kind: "production" }].map(
      (p) => ({ environment: { ...grant.environment, ...p } }),
    ),
  ])
    assert.deepEqual(read(patch), []);
  assert.deepEqual(read({}, {}, { self: "different" }), []);
  assert.deepEqual(read({}, { actual: { account: "wrong" } }), []);
  for (const delta of [-1, 300000])
    assert.deepEqual(read({}, {}, {}, now + delta), []);
});

test("public links come from visible exact published resources only", () => {
  const item = {
    app: "guestbook",
    visible: true,
    resource: { id: "book-a", configurationRevision: 8 },
  };
  const page = {
    slug: "harbour",
    revision: 9,
    document: {
      instances: [
        item,
        { ...item, visible: false },
        { ...item, app: "another-app" },
      ],
    },
  };
  assert.deepEqual(publicationLinks("book-a", [page]), [
    { slug: "harbour", publication: 9, configuration: 8 },
  ]);
  assert.deepEqual(publicationLinks("book-b", [page]), []);
  assert.equal(publicationLinks("book-a", null), null);
});
