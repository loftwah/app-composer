import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fixture, user, origin } from "./helpers/resource-fixture.mjs";
import { workspaceForUser } from "../src/lib/stacks.mjs";
import {
  maintenanceTask,
  runScheduledMaintenance,
} from "../src/lib/maintenance-task.ts";
import {
  manageAgentTools,
  provisionAgentGrant,
  issueAgentGrantConnection,
} from "../src/lib/agent-proposals.ts";
const day = 86400000;
const agent = { id: "agent:qa/tasks", name: "Release reader" };
async function setup(t, connected = false) {
  const f = fixture();
  t.after(() => f.close());
  const migrations = new URL("../migrations/", import.meta.url);
  for (const name of readdirSync(migrations)
    .sort()
    .filter((n) => /^(0008|0016|0018|0047|0048|0072)_/.test(n)))
    f.sqlite.exec(readFileSync(new URL(name, migrations), "utf8"));
  f.sqlite.exec(
    "CREATE TABLE users(id TEXT PRIMARY KEY,role INTEGER,disabled INTEGER,updated_at TEXT)",
  );
  f.sqlite
    .prepare("INSERT INTO users VALUES(?,50,0,CURRENT_TIMESTAMP)")
    .run(user.id);
  const workspace = (await workspaceForUser(f.db, user)).id;
  const base = { action: "maintenance", workspace };
  let now = Date.now() - day,
    reads = 0,
    down = false;
  const options = {
    clock: () => now,
    send: async (url, init) => {
      assert.equal(url, target.url);
      assert.equal(init.redirect, "manual");
      reads++;
      if (down) throw Error("offline");
      return Response.json({
        app: "guestbook",
        revision: target.pin,
        status: "up",
        check: "liveness",
      });
    },
  };
  const read = () => maintenanceTask(f.db, user, base, false, options);
  const write = (v, operation, args = {}) =>
    maintenanceTask(
      f.db,
      user,
      {
        ...base,
        actor: v.actor,
        scope: v.scope,
        expected: v.revision,
        confirm: true,
        operation,
        ...args,
      },
      true,
      options,
    );
  const target = (await read()).targets.find((t) => t.app === "guestbook");
  if (connected) {
    const owner = { id: user.id, name: user.name },
      fallback = { id: "fictional-reviewer", name: "Fictional reviewer" };
    f.sqlite
      .prepare(
        "INSERT INTO creator_members (workspace_id,user_id,role,display_name,email) VALUES (?,?,?,?,?)",
      )
      .run(
        workspace,
        fallback.id,
        "editor",
        fallback.name,
        "reviewer@example.test",
      );
    const grant = await provisionAgentGrant(
      f.db,
      {
        workspace,
        app: "guestbook",
        environment: {
          id: "env-preview-qa",
          kind: "preview",
          account: "fiction-preview",
        },
        rolePack: "qa",
        agent,
        owner,
        fallback,
        issuedBy: user.name,
        expiresAt: new Date(Date.now() + day).toISOString(),
      },
      { now: new Date(now).toISOString() },
    );
    await issueAgentGrantConnection(
      f.db,
      { workspace, grant: grant.id, actor: owner },
      { now: new Date(now).toISOString() },
    );
  }
  const v = await read(),
    g = v.agents[0];
  const config = {
    app: "guestbook",
    task: "verify",
    version: 1,
    pin: target.pin,
    cadence: "daily",
    notify: true,
    policy: "report",
    grant: g?.id ?? null,
    grantRevision: g?.revision ?? null,
  };
  const tool = (action, input) =>
    manageAgentTools(
      {
        user,
        input: { workspace, grant: g.id, agent, ...input },
        request: new Request(
          origin + "/_emdash/api/plugins/composer-stacks/agentScope",
          { method: "POST" },
        ),
      },
      f.runtime,
      action,
    );
  return {
    ...f,
    v,
    config,
    options,
    write,
    read,
    tool,
    advance: (n) => (now += n),
    reads: () => reads,
    offline: (b) => (down = b),
    poll: () => runScheduledMaintenance(f.db, now, options),
  };
}
test("no ambient timer, exact revisions, concurrent tick, missed slots, pause, remove, expired owner", async (t) => {
  const { v, config, write, read, poll, advance, reads, sqlite } =
    await setup(t);
  for (const args of [
    { actor: "other" },
    { workspace: "wrong-id" },
    { config: { ...config, version: 2 } },
    { config: { ...config, pin: "0".repeat(40) } },
    { config: { ...config, url: "https://example.test" } },
  ])
    await assert.rejects(write(v, "save", { config, ...args }));
  let next = await write(v, "save", { config });
  await assert.rejects(write(v, "enable"));
  assert.equal(next.due, null);
  next = await write(next, "enable");
  advance(day * 3);
  await Promise.all([poll(), poll()]);
  next = await read();
  assert.equal(next.latest?.state, "matched");
  assert.equal(reads(), 1);
  assert.equal(next.latest.missed, 2);
  next = await write(next, "pause");
  advance(day);
  assert.deepEqual(await poll(), []);
  next = await write(next, "enable");
  advance(day);
  sqlite.exec("UPDATE users SET disabled=1");
  assert.deepEqual(await poll(), ["held"]);
  assert.equal(reads(), 1);
  sqlite.exec(
    "UPDATE users SET disabled=0; UPDATE creator_workspaces SET access_revision=access_revision+1",
  );
  next = await read();
  assert.equal(next.blocked, true);
  await assert.rejects(write(next, "run"));
  next = await write(next, "remove");
  assert.equal(next.config, null);
});
test("one incident, corrected decision revision, verified recovery", async (t) => {
  const { v, config, write, read, poll, advance, reads, offline, sqlite } =
    await setup(t);
  let next = await write(v, "save", {
    config: { ...config, cadence: "release" },
  });
  next = await write(next, "enable");
  offline(true);
  advance(900000);
  await poll();
  next = await read();
  assert.ok(next.decision);
  assert.ok(next.notified);
  advance(900000);
  await poll();
  assert.equal(
    sqlite.prepare("SELECT count(*) AS n FROM composer_decision_briefs").get()
      .n,
    1,
  );
  for (const [n, key] of [
    [1, "pause"],
    [2, "recheck"],
  ])
    sqlite
      .prepare(
        "INSERT INTO composer_decision_responses(owner_id,decision_id,revision,selected,note,saved_at) VALUES(?,?,?,?,'',CURRENT_TIMESTAMP)",
      )
      .run(user.id, next.decision, n, JSON.stringify([key]));
  next = await read();
  offline(false);
  advance(31000);
  await assert.rejects(write(next, "reply", { response: 1 }));
  next = await write(next, "reply", { response: 2 });
  assert.equal(reads(), 3);
  assert.equal(next.latest.state, "matched");
  assert.equal(next.latest.source, "decision");
  assert.equal(next.decision, undefined);
});
test("one-off scheduled check, explicit scope pickup, real submitted findings and revoked access", async (t) => {
  const { v, config, write, read, poll, advance, tool, sqlite } = await setup(
    t,
    true,
  );
  const saved = await write(v, "save", {
    config: { ...config, cadence: "once" },
  });
  await write(saved, "enable");
  advance(day);
  assert.deepEqual(await poll(), ["checked"]);
  const next = await read();
  assert.equal(next.due, null);
  assert.ok(next.latest.briefing);
  assert.equal((await tool("scope", {})).maintenance, undefined);
  const { maintenance: m } = await tool("scope", { maintenance: true });
  assert.equal(m.briefing, next.latest.briefing);
  const change = {
    kind: "actions",
    summary:
      "Guestbook reported the expected release. Verify the public welcome page separately.",
    actions: [
      {
        op: "verify",
        target: "public welcome page",
        detail: "Compare the public heading with the expected title.",
      },
    ],
  };
  assert.match(m.task, /Report evidence only/);
  await tool("submit", {
    briefing: m.briefing,
    repository: m.repository,
    commit: "0".repeat(40),
    evidence: [m.evidence[0].id],
    risk: "low",
    change,
  });
  assert.equal((await read()).proposal, null);
  assert.equal(
    (await tool("scope", { maintenance: true })).maintenance.briefing,
    m.briefing,
  );
  const { proposal } = await tool("submit", {
    briefing: m.briefing,
    repository: m.repository,
    commit: m.commit,
    evidence: [m.evidence[0].id],
    risk: "low",
    change,
  });
  assert.equal((await read()).proposal?.id, proposal.id);
  assert.equal((await tool("scope", { maintenance: true })).maintenance, null);
  sqlite.exec("UPDATE creator_agent_grants SET revoked_at=CURRENT_TIMESTAMP");
  assert.ok((await read()).blocked);
});

test("event pickup sticks to the original observation, expires, and cannot outlive a grant change", async (t) => {
  const { v, config, write, read, poll, advance, tool, sqlite, reads } =
    await setup(t, true);
  const weekly = await write(v, "save", {
    config: { ...config, cadence: "weekly" },
  });
  await assert.rejects(write(weekly, "enable"));
  const saved = await write(weekly, "save", {
    config: { ...config, cadence: "release", policy: "recommend" },
  });
  await write(saved, "enable");
  advance(900000);
  await poll();
  const first = await read();
  advance(900000);
  await poll();
  assert.equal(reads(), 2);
  assert.equal((await read()).latest.briefing, first.latest.briefing);
  const { maintenance } = await tool("scope", { maintenance: true });
  assert.equal(maintenance.run, first.latest.id);
  assert.match(maintenance.task, /Suggest a verification step/);
  sqlite.exec(
    "UPDATE creator_agent_briefings SET as_of='2024-01-01T00:00:00Z'",
  );
  assert.equal((await tool("scope", { maintenance: true })).maintenance, null);
  sqlite.exec("UPDATE creator_agent_grants SET revision=revision+1");
  advance(900000);
  assert.deepEqual(await poll(), ["held"]);
  assert.equal(reads(), 2);
  assert.ok((await read()).blocked);
});
test("notification failure keeps a check receipt and only retries delivery", async (t) => {
  const { v, config, write, read, offline, sqlite, reads } = await setup(t);
  const saved = await write(v, "save", { config });
  sqlite.exec("ALTER TABLE composer_decision_briefs RENAME TO unavailable");
  offline(true);
  const checked = await write(saved, "run");
  assert.equal(checked.notified, false);
  assert.equal((await read()).latest.state, "network");
  sqlite.exec("ALTER TABLE unavailable RENAME TO composer_decision_briefs");
  const notified = await write(checked, "notify");
  assert.equal(notified.notified, true);
  await assert.rejects(write(notified, "notify"));
  assert.equal(reads(), 1);
});

test("portable inspection prompts have all required context and no edit authority", async (t) => {
  const { reviewPrompt, workshopReview } =
    await import("../src/lib/maintenance-suggestions.ts");
  const { v } = await setup(t);
  for (const target of v.targets)
    for (const id of [
      "health",
      "find-bug",
      "regressions",
      "updates",
      "remove-unused",
      "costs",
      "accessibility",
    ]) {
      const prompt = reviewPrompt(id, target, "Check one public page.");
      assert.deepEqual(prompt.missing, []);
      assert.ok(prompt.text.includes(target.pin));
      assert.doesNotMatch(prompt.text, /NEEDED:/);
    }
  assert.match(workshopReview, /SHA-256 [a-f0-9]{64}/);
});

test("an interrupted notification acknowledgement reuses the original incident evidence", async (t) => {
  const { v, config, write, read, poll, advance, offline, sqlite } =
    await setup(t);
  const saved = await write(v, "save", {
    config: { ...config, cadence: "release" },
  });
  await write(saved, "enable");
  offline(true);
  sqlite.exec(`CREATE TRIGGER lose_ack BEFORE UPDATE ON composer_maintenance_tasks
 WHEN json_extract(NEW.record,'$.notified')=1 BEGIN SELECT RAISE(ABORT,'interrupted after storing brief');END`);
  advance(900000);
  await poll();
  const failed = await read();
  assert.ok(failed.decision);
  assert.equal(failed.notified, false);
  const briefs = () =>
    sqlite.prepare("SELECT brief FROM composer_decision_briefs").all();
  const original = briefs();
  assert.equal(original.length, 1);
  sqlite.exec("DROP TRIGGER lose_ack");
  advance(900000);
  await poll();
  const recovered = await read();
  assert.ok(recovered.latest.at > failed.latest.at);
  assert.equal(recovered.decision, failed.decision);
  assert.equal(recovered.notified, true);
  assert.deepEqual(briefs(), original);
});
