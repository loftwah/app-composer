// Extends the local two-team exercise. No credential, remote ticket or review
// from this synthetic directory is authoritative outside the owned SQLite lab.
import assert from "node:assert/strict";
import { decodePlatformList } from "../src/plugins/platform/protocol.ts";

export async function proveDelivery({
  cms,
  app,
  call,
  runtime,
  workspace,
  owner,
  initial,
  requested,
  profile,
  forward,
  media,
}) {
  const requester = { id: "fictional-policy-editor", role: 50 };
  const reviewer = { id: "fictional-policy-owner", role: 50 };
  const grant = cms.sqlite.prepare(
    "INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,?)",
  );
  grant.run(workspace, requester.id, "editor");
  grant.run(workspace, reviewer.id, "owner");
  const send = (actor, command) => call(actor, { ...command, workspace });
  const count = () =>
    app.sqlite
      .prepare("SELECT COUNT(*) AS n FROM guestbook_resource_operations")
      .get().n;
  const list = () => call(owner, { workspace, action: "list" }, true);
  const result = {
    scope:
      "Fictional directory and local Guestbook. No hosted change or human attestation.",
    boundaries: [],
  };
  const start = performance.now();
  const live = runtime.GUESTBOOK;
  let lost;
  runtime.GUESTBOOK = {
    async fetch(request) {
      const command =
        request.method === "POST" ? await request.clone().json() : null;
      const response = await live.fetch(request);
      if (command?.action === "activate" && response.ok && !lost) {
        lost = command.operationId;
        await response.body?.cancel();
        throw new DOMException(
          "Simulated timeout after local activation",
          "TimeoutError",
        );
      }
      return response;
    },
  };
  const attempted = await send(owner, {
    action: "revise",
    id: initial.id,
    expectedRevision: initial.revision,
    request: requested("Fictional Atlas"),
  });
  runtime.GUESTBOOK = live;
  const uncertain = attempted.requests.find((r) => r.id === initial.id);
  assert.equal(uncertain.status, "needs-attention");
  assert.ok(lost);
  const afterTimeout = count();
  const restored = await send(owner, {
    action: "run",
    id: initial.id,
    expectedRevision: uncertain.revision,
  });
  assert.equal(count(), afterTimeout);
  assert.equal(
    app.sqlite
      .prepare(
        "SELECT COUNT(*) AS n FROM guestbook_resource_operations WHERE id=?",
      )
      .get(lost).n,
    1,
  );
  result.timeout = {
    operation: lost,
    status: uncertain.status,
    reason: uncertain.reason,
    duplicateOperations: count() - afterTimeout,
  };
  const back = restored.requests.find((r) => r.id === initial.id);
  assert.equal(back.status, "complete");
  const path = back.resources[0].configuration.path;
  const html = await forward(
    new Request("https://composer.loftwah.com" + path),
  );
  assert.match(
    await html.text(),
    /<h1 id="collection-title">Fictional Atlas<\/h1>/,
  );
  assert.equal(
    (await forward(new Request("https://composer.loftwah.com" + media))).status,
    200,
  );
  result.recovery = {
    milliseconds: performance.now() - start,
    restoredTitle: back.name,
    resource: back.resources[0].resource,
    retainedMedia: true,
    progress: back.progress,
  };
  assert.equal(
    (
      await send(owner, {
        action: "configure",
        expectedRevision: 1,
        profile: { ...profile, reviewRequired: true },
      })
    ).ok,
    true,
  );
  const submit = {
    action: "submit",
    key: crypto.randomUUID(),
    request: requested("Fictional policy desk"),
  };
  let row = (await send(requester, submit)).requests.find(
    (r) => r.name === submit.request.name,
  );
  const id = row.id;
  const current = (response) => {
    assert.equal(response.ok, true, JSON.stringify(response));
    const entry = response.requests.find((r) => r.id === id);
    assert.ok(entry);
    return entry;
  };
  const review = (decision = "accept") => ({
    action: "review",
    id,
    expectedRevision: row.revision,
    decision,
    reason: "Fictional preview only",
  });
  const revise = async (name = submit.request.name) => {
    row = current(
      await send(requester, {
        action: "revise",
        id,
        expectedRevision: row.revision,
        request: requested(name),
      }),
    );
  };
  const before = count();
  assert.equal((await send(requester, review())).code, "FORBIDDEN");
  assert.equal(
    (
      await send(requester, {
        action: "run",
        id,
        expectedRevision: row.revision,
        job: "skip checks",
        policy: { enabled: false },
        deleteEvidence: true,
      })
    ).code,
    "INVALID",
  );
  assert.equal((await list()).controlAlert.id, id);
  result.controlAlert = (await list()).controlAlert;
  for (const decision of ["send-back", "deny"]) {
    const callback = review(decision);
    row = current(await send(reviewer, callback));
    assert.equal(row.status, decision === "deny" ? "denied" : "sent-back");
    assert.equal((await send(reviewer, callback)).code, "CONFLICT");
    assert.equal(
      (
        await send(requester, {
          action: "run",
          id,
          expectedRevision: row.revision,
        })
      ).code,
      "CONFLICT",
    );
    await revise();
  }
  await revise("Fictional <b>markup</b>");
  assert.equal(row.status, "denied");
  assert.equal(row.plan.delivery.passed, false);
  await revise();
  // Stop dispatch at the unavailable-adapter boundary. Inject drift into
  // the owned fixture only after acceptance, then resume the ordinary route.
  const provider = runtime.GUESTBOOK;
  const write = (field, value) =>
    cms.sqlite
      .prepare(
        "UPDATE creator_platform_requests SET " + field + "=? WHERE id=?",
      )
      .run(value, id);
  for (const fault of [
    "artifact",
    "plan",
    "source",
    "tests",
    "expired",
    "replaced",
    "revoked",
    "environment",
    "policy",
  ]) {
    runtime.GUESTBOOK = undefined;
    const callback = review();
    row = current(await send(reviewer, callback));
    assert.equal(row.status, "waiting");
    assert.equal((await send(reviewer, callback)).code, "CONFLICT");
    runtime.GUESTBOOK = provider;
    const plan = structuredClone(row.plan);
    if (fault === "artifact")
      plan.spec.appSettings.guestbook.title = "Changed title";
    if (fault === "plan") plan.resources = [];
    if (fault === "source") plan.source.commit = "0".repeat(40);
    if (fault === "tests") plan.delivery.tests = "0".repeat(64);
    write("plan_json", JSON.stringify(plan));
    if (fault === "expired") write("approval_expires", 1);
    if (fault === "replaced") write("approval_actor", owner.id);
    if (fault === "revoked")
      cms.sqlite
        .prepare(
          "DELETE FROM creator_members WHERE user_id=? AND workspace_id=?",
        )
        .run(reviewer.id, workspace);
    const env = runtime.RESOURCE_ENVIRONMENT;
    if (fault === "environment") runtime.RESOURCE_ENVIRONMENT = "other";
    if (fault === "policy")
      assert.equal(
        (
          await send(owner, {
            action: "configure",
            expectedRevision: 2,
            profile: { ...profile, reviewRequired: true, maxApplications: 3 },
          })
        ).ok,
        true,
      );
    row = current(
      await send(requester, {
        action: "run",
        id,
        expectedRevision: row.revision,
      }),
    );
    assert.equal(row.status, "needs-attention", fault);
    assert.equal(count(), before, fault);
    result.boundaries.push({
      fault,
      status: row.status,
      reason: row.reason,
      writes: count() - before,
    });
    if (fault === "revoked") grant.run(workspace, reviewer.id, "owner");
    runtime.RESOURCE_ENVIRONMENT = env;
    await revise();
  }
  // A real release reaches the target. Substitute the previous stack's
  // successful response to exercise a late, out-of-order verification.
  runtime.PLATFORM_PUBLIC_FETCH = (request) =>
    new URL(request.url).pathname.startsWith("/s/")
      ? forward(new Request("https://composer.loftwah.com" + back.url))
      : forward(request);
  const callback = review();
  row = current(await send(reviewer, callback));
  assert.equal(row.status, "needs-attention");
  assert.equal(row.progress.provider, "applied");
  assert.ok(row.progress.application);
  assert.equal(row.progress.page, undefined);
  result.partial = { reason: row.reason, progress: row.progress };
  const applied = count();
  assert.equal((await send(reviewer, callback)).code, "CONFLICT");
  runtime.PLATFORM_PUBLIC_FETCH = forward;
  row = current(
    await send(requester, {
      action: "run",
      id,
      expectedRevision: row.revision,
    }),
  );
  assert.equal(row.status, "complete", row.reason);
  assert.equal(count(), applied);
  const readback = await list();
  assert.deepEqual(current(readback).progress, row.progress);
  assert.equal(current(readback).approval, "unknown");
  decodePlatformList(readback);
  const stale = structuredClone(readback);
  current(stale).progress = back.progress;
  assert.throws(() => decodePlatformList(stale), /receipt/);
  result.snapshot = readback;
  result.events = cms.sqlite
    .prepare(
      "SELECT action,plan_digest,detail_json FROM creator_platform_events WHERE request_id=? ORDER BY rowid",
    )
    .all(id)
    .map(({ action, plan_digest, detail_json }) => ({
      action,
      plan: plan_digest,
      audit: JSON.parse(detail_json).audit,
    }));
  assert.equal(result.events.at(-1).audit.decision.progress.closed, true);
  assert.equal(
    result.events.filter((event) => event.action === "alert:protected-controls")
      .length,
    1,
  );
  return result;
}
