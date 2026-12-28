import { fixture, user, origin } from "../tests/helpers/resource-fixture.mjs";
import { platformPublicFixture } from "../tests/helpers/platform-public-fixture.mjs";
import { workspaceForUser } from "../src/lib/stacks.mjs";
import { managePlatform } from "../src/lib/platform-admin.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const profile = {
  enabled: true,
  reviewRequired: true,
  allowedRecipes: ["guestbook"],
  environments: ["preview"],
  dataClasses: ["synthetic"],
  maxApplications: 2,
};
const request = {
  version: 1,
  name: "Fictional visitors",
  recipe: "guestbook",
  environment: "preview",
  dataClass: "synthetic",
  location: "provider-default",
  quota: "small",
  contributions: "closed",
};
for (const scenario of [
  "accept",
  "legacy-waiting",
  "legacy-interrupted",
  "human",
  "agent",
  "self-waiver",
  "tampered",
  "policy",
  "source",
  "target",
  "revoked",
  "disabled-requester",
  "disabled-reviewer",
  "demoted-reviewer",
  "rejoined",
  "reenabled",
  "expired",
  "malformed",
  "unsupported",
  "denied",
]) {
  test("team approval and replay / " + scenario, async (t) => {
    const f = fixture();
    t.after(() => f.close());
    for (const name of ["0008_workspace_access", "0010_member_app_grants"])
      f.sqlite.exec(readFileSync("migrations/" + name + ".sql", "utf8"));
    f.runtime.PLATFORM_PUBLIC_FETCH = platformPublicFixture(f);
    const workspace = (await workspaceForUser(f.db, user)).id;
    const reviewer = { ...user, id: "fictional-reviewer" },
      other = { ...user, id: "fictional-outsider" };
    f.sqlite
      .prepare(
        "INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,'owner')",
      )
      .run(workspace, reviewer.id);
    f.sqlite.exec(
      "CREATE TABLE users(id TEXT PRIMARY KEY,role INTEGER,disabled INTEGER DEFAULT 0,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)",
    );
    for (const account of [user, reviewer, other])
      f.sqlite
        .prepare("INSERT INTO users(id,role) VALUES(?,?)")
        .run(account.id, account.role);
    const send = (actor, input) =>
      managePlatform(
        {
          user: actor,
          input: { workspace, ...input },
          request: new Request(
            origin + "/_emdash/api/plugins/composer-stacks/platform",
            {
              method: "POST",
              headers: { Origin: origin, "X-EmDash-Request": "1" },
            },
          ),
        },
        f.runtime,
      );
    const config = { action: "configure", profile, expectedRevision: 0 };
    assert.equal((await send(user, config)).ok, true);
    const changes = {
      malformed: { account: "unexpected" },
      unsupported: { recipe: "knowledge" },
      denied: { dataClass: "internal" },
    };
    const submit = {
      action: "submit",
      key: crypto.randomUUID(),
      request: { ...request, ...changes[scenario] },
    };
    const result = await send(user, submit);
    assert.equal(f.app.writes.length, 0);
    if (scenario === "malformed") return assert.equal(result.code, "INVALID");
    const row = result.requests[0];
    if (["unsupported", "denied"].includes(scenario))
      return assert.equal(row.status, "denied");
    assert.equal(row.status, "waiting");
    const review = {
      action: "review",
      id: row.id,
      expectedRevision: row.revision,
      decision: "accept",
      reason: "Fictional preview only",
    };
    assert.equal((await send(user, review)).ok, false);
    assert.equal((await send(other, review)).ok, false);
    assert.equal(f.app.writes.length, 0);
    if (scenario === "self-waiver") {
      const denied = await send(user, {
        ...config,
        expectedRevision: 1,
        profile: { ...profile, reviewRequired: false },
      });
      assert.equal(denied.code, "FORBIDDEN");
      assert.equal(
        f.sqlite
          .prepare(
            "SELECT COUNT(*) AS n FROM creator_platform_events WHERE action='alert:protected-controls'",
          )
          .get().n,
        1,
      );
      return;
    }
    if (scenario.startsWith("legacy")) {
      delete row.plan.delivery;
      f.sqlite
        .prepare(
          "UPDATE creator_platform_requests SET plan_json=?,status=? WHERE id=?",
        )
        .run(
          JSON.stringify(row.plan),
          scenario === "legacy-waiting" ? "waiting" : "verifying",
          row.id,
        );
      if (scenario === "legacy-waiting") {
        const refused = await send(reviewer, review);
        assert.equal(refused.code, "CONFLICT");
        assert.match(refused.message, /revise the saved request/);
      }
      const held = (
        await send(user, {
          action: "run",
          id: row.id,
          expectedRevision: row.revision,
        })
      ).requests[0];
      assert.equal(held.status, "needs-attention");
      assert.match(held.reason, /revise the saved request/);
      assert.equal(f.app.writes.length, 0);
      const revised = (
        await send(user, {
          action: "revise",
          id: row.id,
          expectedRevision: held.revision,
          request,
        })
      ).requests[0];
      assert.equal(revised.id, row.id);
      assert.ok(revised.plan.delivery.candidate);
      assert.equal(
        (
          await send(reviewer, {
            ...review,
            expectedRevision: revised.revision,
          })
        ).requests[0].status,
        "complete",
      );
      return;
    }
    if (scenario === "tampered") {
      row.plan.spec.appSettings.guestbook.title = "Substituted";
      f.sqlite
        .prepare("UPDATE creator_platform_requests SET plan_json=? WHERE id=?")
        .run(JSON.stringify(row.plan), row.id);
      assert.equal((await send(reviewer, review)).code, "CONFLICT");
      return assert.equal(f.app.writes.length, 0);
    }
    if (scenario === "human" || scenario === "agent") {
      f.runtime.PLATFORM_REVIEW_KIND = async (account, plan) => {
        assert.equal(account, reviewer.id);
        assert.equal(plan, row.planDigest);
        return scenario;
      };
    }
    if (scenario === "policy")
      await send(user, { ...config, expectedRevision: 1 });
    if (scenario === "source") f.app.source("9".repeat(40));
    if (scenario === "target") f.runtime.RESOURCE_ENVIRONMENT = "preview";
    if (scenario === "revoked")
      f.sqlite
        .prepare("DELETE FROM creator_members WHERE user_id=?")
        .run(user.id);
    if (scenario === "expired")
      f.sqlite.exec(
        "CREATE TRIGGER expire_review AFTER UPDATE OF approval_actor ON creator_platform_requests BEGIN UPDATE creator_platform_requests SET approval_expires=0 WHERE id=NEW.id; END;",
      );
    const interrupt = {
      "disabled-requester": "UPDATE users SET disabled=1 WHERE id=NEW.actor_id",
      "disabled-reviewer":
        "UPDATE users SET disabled=1 WHERE id=NEW.approval_actor",
      "demoted-reviewer":
        "UPDATE users SET role=10 WHERE id=NEW.approval_actor",
      rejoined:
        "DELETE FROM creator_members WHERE user_id=NEW.actor_id; INSERT INTO creator_members(workspace_id,user_id,role) VALUES(NEW.workspace_id,NEW.actor_id,'owner'); UPDATE creator_workspaces SET access_revision=access_revision+2 WHERE id=NEW.workspace_id",
      reenabled:
        "UPDATE users SET disabled=1 WHERE id=NEW.approval_actor; UPDATE users SET disabled=0,updated_at='new-activation' WHERE id=NEW.approval_actor",
    }[scenario];
    if (interrupt)
      f.sqlite.exec(
        `CREATE TRIGGER pause AFTER UPDATE OF approval_actor ON creator_platform_requests BEGIN ${interrupt}; END;`,
      );
    const decision = await send(reviewer, review);
    if (interrupt) {
      const held = f.sqlite
        .prepare(
          "SELECT revision,status,approval_digest FROM creator_platform_requests",
        )
        .get();
      assert.ok(held.approval_digest);
      assert.equal(f.app.writes.length, 0);
      const invoker = scenario === "disabled-requester" ? reviewer : user;
      f.sqlite.exec(
        "UPDATE creator_platform_requests SET status='running',lease_until=1",
      );
      await send(invoker, {
        action: "run",
        id: row.id,
        expectedRevision: held.revision,
      });
      assert.equal(
        f.sqlite.prepare("SELECT status FROM creator_platform_requests").get()
          .status,
        "needs-attention",
      );
      return assert.equal(f.app.writes.length, 0);
    }
    if (!["accept", "human", "agent"].includes(scenario))
      return assert.equal(f.app.writes.length, 0);
    assert.equal(
      decision.requests[0].approval,
      scenario === "accept" ? "unknown" : scenario,
    );
    assert.equal(decision.requests[0].progress.closed, true);
    const event = JSON.parse(
      f.sqlite
        .prepare(
          "SELECT detail_json FROM creator_platform_events WHERE action='verified:existing-resource'",
        )
        .get().detail_json,
    );
    assert.equal(event.audit.deployment.invokedBy, reviewer.id);
    assert.equal(event.audit.deployment.reviewerSeparateFromRequester, true);
    assert.equal(event.audit.deployment.reviewerSeparateFromInvoker, false);
    assert.equal(decision.requests[0].status, "complete");
    const count = f.app.writes.length;
    assert.ok(count > 0);
    const again = await send(user, submit);
    assert.equal(again.requests.length, 1);
    assert.equal(again.requests[0].stackId, decision.requests[0].stackId);
    assert.equal(f.app.writes.length, count);
  });
}
