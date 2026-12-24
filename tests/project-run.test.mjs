import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { fixture } from "./helpers/owner-feedback.mjs";
import {
  listInboxReview,
  projectAgents,
  readThread,
  saveOwnerFeedback,
} from "../src/lib/owner-feedback.ts";
import { projectScope } from "../src/lib/project-run.ts";

const runtime = "data:text/javascript,export const env={}; // project runs";
const { env } = await import(runtime);
const hooks = registerHooks({
  resolve(id, context, next) {
    return id === "cloudflare:workers"
      ? { url: runtime, shortCircuit: true }
      : next(id, context);
  },
});
const { createPlugin } =
  await import("../src/plugins/project-evidence.ts").finally(() =>
    hooks.deregister(),
  );
const plugin = createPlugin();
const project = "loftwah/app-composer";
const source = "b".repeat(40);
const url = `https://github.com/${project}/commit/${source}`;
const owner = "admin";
const denied = { status: 403 };
const conflict = { status: 409 };

function setup(t) {
  const { sql, db, save, input } = fixture(t);
  env.DB = db;
  const token = (id) => "ec_pat_" + id.padEnd(43, "Z");
  for (const id of ["first", "other", "expired", "mixed", "tenant"]) {
    const scopes =
      id === "mixed" ? [projectScope, "content:write"] : [projectScope];
    sql
      .prepare("INSERT INTO _emdash_api_tokens VALUES (?, ?, ?, ?, ?, ?)")
      .run(
        id,
        id === "tenant" ? "elsewhere" : owner,
        createHash("sha256").update(token(id)).digest("base64url"),
        "Desk " + id,
        JSON.stringify(scopes),
        new Date(Date.now() + (id === "expired" ? -1 : 3600000)).toISOString(),
      );
  }
  const tool = (name, args, id = "first", role = 50) =>
    plugin.routes[name].handler({
      input: args,
      user: { id: owner, role },
      request: new Request("https://example.test/_emdash/api/mcp", {
        headers: { Authorization: "Bearer " + token(id) },
      }),
    });
  const open = () =>
    saveOwnerFeedback(
      db,
      owner,
      {
        ...input,
        requestId: randomUUID(),
        incident: false,
        target: { type: "project", id: project, revision: source },
      },
      async () => ({
        project,
        environment: "local",
        build: source,
        title: "Evidence",
        url,
      }),
    );
  const control = (thread, action, extra) => ({
    action,
    note: "Compare release receipts.",
    requestId: randomUUID(),
    revision: thread.events.at(-1).revision,
    threadId: thread.id,
    ...(action === "delegate" && { agentId: "first" }),
    ...extra,
  });
  const act = (thread, action, extra) => save(control(thread, action, extra));
  const list = (id) =>
    tool("read", { project, awaitingAgent: true }, id).then(({ items }) =>
      items.map((row) => row.id),
    );
  const describe = (thread) => tool("read", { project, threadId: thread.id });
  const submit = (thread, step, extra) => ({
    requestId: randomUUID(),
    threadId: thread.id,
    project,
    source,
    revision: thread.events.at(-1).revision,
    evidence: [url],
    note: JSON.stringify({
      version: "project-run/v1",
      step,
      run: thread.run.id,
      summary: step + " at pinned source",
      ...(step !== "deliver" && { next: "Read the second receipt." }),
      ...(step !== "claim" && { lease: thread.run.lease }),
      ...extra,
    }),
  });
  const propose = (thread, step) =>
    tool("propose", submit(thread, step)).then((r) => r.thread);
  const age = (thread, minutes) =>
    sql
      .prepare(
        "UPDATE composer_owner_feedback SET created_at=? WHERE event_id=?",
      )
      .run(
        new Date(Date.now() - minutes * 60000).toISOString(),
        thread.events.at(-1).id,
      );
  return {
    db,
    sql,
    open,
    save,
    tool,
    control,
    act,
    list,
    describe,
    submit,
    propose,
    age,
  };
}

test("only the named current grant can claim a pinned goal, including across stale tabs and retries", async (t) => {
  const { db, sql, open, save, control, act, list, tool, describe, submit } =
    setup(t);
  const initial = await open();
  assert.deepEqual(
    (await projectAgents(db, owner)).map((agent) => agent.id),
    ["first", "other"],
  );
  for (const id of ["mixed", "expired", "tenant", "missing"]) {
    await assert.rejects(act(initial, "delegate", { agentId: id }), conflict);
    await assert.rejects(list(id), denied);
  }
  await assert.rejects(tool("read", { project }, "first", 20), denied);
  const assignment = control(initial, "delegate");
  const queued = await save(assignment);
  assert.equal((await save(assignment)).run.id, queued.run.id);
  await assert.rejects(save({ ...assignment, agentId: "other" }), conflict);
  assert.deepEqual(await list(), [initial.id]);
  assert.deepEqual(await list("other"), []);
  assert.equal((await describe(queued)).protocol.step, "claim");
  const claim = submit(queued, "claim");
  await assert.rejects(tool("propose", claim, "other"), denied);
  await assert.rejects(
    tool("propose", { ...claim, source: "a".repeat(40) }),
    conflict,
  );
  await assert.rejects(
    tool("propose", { ...claim, project: "loftwah/composer-media-studio" }),
    { status: 404 },
  );
  await assert.rejects(
    tool("propose", { ...claim, evidence: ["https://example.test"] }),
    conflict,
  );
  await assert.rejects(
    tool("propose", { ...claim, note: "Skip review" }),
    conflict,
  );
  await assert.rejects(
    tool("propose", submit(queued, "claim", { publish: true })),
    conflict,
  );
  const race = await Promise.allSettled(
    [claim, submit(queued, "claim")].map((value) => tool("propose", value)),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const working = await readThread(db, owner, initial.id);
  const won = { ...claim, requestId: working.run.lease };
  assert.equal((await tool("propose", won)).thread.events.length, 3);
  await assert.rejects(
    tool("propose", { ...won, evidence: [url, "https://example.test"] }),
    conflict,
  );
  await assert.rejects(act(queued, "pause"), conflict);
  assert.deepEqual(await list(), []);
  sql.exec("DELETE FROM _emdash_api_tokens WHERE id='first'");
  await assert.rejects(tool("propose", submit(working, "deliver")), denied);
  const manual = await act(working, "takeover");
  assert.equal(manual.next, null);
  assert.equal(
    (await act(manual, "delegate", { agentId: "other" })).run.agent.id,
    "other",
  );
});

test("interruption, pause and takeover preserve a checkpoint without accepting an old lease", async (t) => {
  const { db, open, act, list, tool, describe, submit, propose, age } =
    setup(t);
  const claimed = await propose(await act(await open(), "delegate"), "claim");
  const saved = await propose(claimed, "checkpoint");
  age(saved, 11);
  const annotated = await act(saved, "reply");
  assert.equal((await describe(saved)).protocol.step, "claim");
  assert.deepEqual(await list(), [saved.id]);
  await assert.rejects(propose(annotated, "deliver"), conflict);
  const reclaimed = await propose(annotated, "claim");
  assert.notEqual(reclaimed.run.lease, saved.run.lease);
  assert.equal(reclaimed.run.checkpoint, saved.run.checkpoint);
  const paused = await act(reclaimed, "pause");
  assert.equal((await describe(paused)).protocol.step, "wait");
  assert.deepEqual(await list(), []);
  assert.equal(
    (await listInboxReview(db, owner, "project-requests")).items.length,
    0,
  );
  await assert.rejects(propose(reclaimed, "deliver"), conflict);
  await assert.rejects(propose(paused, "claim"), conflict);
  const resumed = await act(paused, "resume");
  const working = await propose(resumed, "claim");
  await assert.rejects(
    tool("propose", submit(working, "deliver", { lease: reclaimed.run.lease })),
    conflict,
  );
  const done = submit(working, "deliver");
  const reviewed = (await tool("propose", done)).thread;
  assert.equal(reviewed.run.state, "review");
  assert.deepEqual(
    (await listInboxReview(db, owner, "review")).items.map((r) => r.id),
    [saved.id],
  );
  const manual = await act(reviewed, "takeover");
  assert.equal((await tool("propose", done)).thread.run.state, "manual");
  assert.equal((await listInboxReview(db, owner, "review")).items.length, 0);
  await assert.rejects(propose(manual, "claim"), conflict);
  const assigned = await act(manual, "delegate");
  const renewed = await propose(assigned, "claim");
  assert.equal(renewed.next, "agent");
  assert.equal(renewed.awaiting, null);
  const closed = await act(renewed, "resolve-evidence");
  assert.equal(closed.state, "closed");
  await assert.rejects(propose(renewed, "deliver"), conflict);
  assert.equal((await act(closed, "reopen-evidence")).run.state, "manual");
});

test("one offline dependency does not hide unrelated work and never replays after a stop", async (t) => {
  const { open, act, list, propose, submit, tool, age } = setup(t);
  const queued = await act(await open(), "delegate");
  const blocked = await propose(await propose(queued, "claim"), "blocked");
  const second = await act(await open(), "delegate");
  assert.deepEqual(await list(), [second.id]);
  await assert.rejects(propose(blocked, "claim"), conflict);
  await propose(await propose(second, "claim"), "deliver");
  age(blocked, 6);
  assert.deepEqual(await list(), [queued.id]);
  const changed = await act(blocked, "redirect", {
    note: "Compare the new control.",
  });
  assert.notEqual(changed.run.id, queued.run.id);
  await assert.rejects(
    tool("propose", submit(changed, "claim", { run: queued.run.id })),
    conflict,
  );
  const stopped = await act(changed, "stop");
  await assert.rejects(act(stopped, "resume"), conflict);
  assert.deepEqual(await list(), []);
  await assert.rejects(propose(stopped, "claim"), conflict);
});

test("grant write rate recovers without an attempt ceiling or charging retries twice", async (t) => {
  const { sql, open, act, propose, submit, tool } = setup(t);
  let thread = await propose(await act(await open(), "delegate"), "claim");
  for (let i = 1; i < 29; i++) thread = await propose(thread, "checkpoint");
  const final = submit(thread, "checkpoint");
  thread = (await tool("propose", final)).thread;
  assert.equal(
    (await tool("propose", final)).thread.events.length,
    thread.events.length,
  );
  await assert.rejects(propose(thread, "deliver"), { status: 429 });
  sql
    .prepare(
      "UPDATE composer_owner_feedback SET created_at=? WHERE actor_id='first'",
    )
    .run(new Date(Date.now() - 62000).toISOString());
  assert.equal((await propose(thread, "deliver")).run.state, "review");
});

test("owner follow-up keeps the agent and source but asks for a fresh claim", async (t) => {
  const { open, act, propose, list } = setup(t);
  const assigned = await act(await open(), "delegate");
  const delivered = await propose(await propose(assigned, "claim"), "deliver");
  const followUp = await act(delivered, "return", {
    note: "Check the third receipt.",
  });
  assert.equal(followUp.run.goal, "Check the third receipt.");
  assert.notEqual(followUp.run.id, assigned.run.id);
  assert.equal(followUp.run.agent.id, assigned.run.agent.id);
  assert.deepEqual(followUp.context.target, assigned.context.target);
  assert.deepEqual(await list(), [assigned.id]);
  await assert.rejects(propose(followUp, "deliver"), conflict);
  const claimed = await propose(followUp, "claim");
  const reviewed = await propose(claimed, "deliver");
  assert.equal(reviewed.awaiting, "attempt");
  assert.equal((await act(reviewed, "resolve-evidence")).run.state, "resolved");
});
