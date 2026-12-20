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
  "policy",
  "source",
  "target",
  "revoked",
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
    const decision = await send(reviewer, review);
    if (scenario !== "accept") return assert.equal(f.app.writes.length, 0);
    assert.equal(decision.requests[0].status, "complete");
    const count = f.app.writes.length;
    assert.ok(count > 0);
    const again = await send(user, submit);
    assert.equal(again.requests.length, 1);
    assert.equal(again.requests[0].stackId, decision.requests[0].stackId);
    assert.equal(f.app.writes.length, count);
  });
}
