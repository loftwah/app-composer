import test from "node:test";
import assert from "node:assert/strict";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";
import { audienceWorkspace, listAudiencePosts, readAudienceConversation, readAudienceInbox, saveAudienceWork } from "../src/lib/bluesky-audience.ts";

import { audienceReplyStatus, emptyTriage } from "../src/lib/bluesky-audience-contract.ts";

const schema = ["0003_stacks.sql", "0031_share_calendar.sql", "0032_share_calendar_packages.sql",
  "0034_share_approvals.sql", "0035_bluesky_deliveries.sql",
  "0037_portfolio_no_stack.sql", "0055_bluesky_audience.sql", "0065_audience_triage.sql"].map(migration).join("\n");
const workspace = "00000000-0000-4000-8000-000000000001";
const item = "00000000-0000-4000-8000-000000000002";
const owner = "fixture-owner";
const now = "2026-12-05T07:37:00.000Z";
const self = "did:plc:abcdefghijklmnopqrstuvwx";
const other = "did:plc:bcdefghijklmnopqrstuvwxy";
const ref = (did, key) => ({ uri: `at://${did}/app.bsky.feed.post/${key}`, cid: `bafy-${key}` });
const root = ref(self, "original");
const direct = ref(other, "direct");
const target = { workspace, item, approval: 3 };
const author = (did) => ({ did, handle: did === self ? "owner.example" : "visitor.example" });

function post(reference, did, text, reply) {
  return {
    ...reference, author: author(did), indexedAt: now, likeCount: 1, replyCount: 1,
    record: { $type: "app.bsky.feed.post", text, ...(reply && { reply }) },
  };
}
const original = post(root, self, "An owned public post.");
const reply = post(direct, other, "Where do I try it?", { root, parent: root });
const response = { ...post(ref(self, "answer"), self, "Here you go.", { root, parent: direct }), replyCount: 0 };
const alien = post(ref(other, "alien"), other, "Unrelated content.", { root: ref(other, "wrong"), parent: root });
const thread = (entry, replies) => ({ $type: "app.bsky.feed.defs#threadViewPost", post: entry, replies });

function provider({ rootPost = original, directPost = reply, replies = [], fail = false } = {}) {
  return async (url, options) => {
    assert.equal(url.origin, "https://public.api.bsky.app");
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers.authorization, undefined);
    if (fail) return new Response(null, { status: 503 });
    if (url.pathname.endsWith(".getPosts")) {
      assert.deepEqual(url.searchParams.getAll("uris"), [root.uri]);
      return Response.json({ posts: [rootPost] });
    }
    assert.equal(url.searchParams.get("uri"), root.uri);
    if (url.pathname.endsWith(".getLikes"))
      return Response.json({ ...root, likes: [{ actor: author(other) }, { actor: author(other) }] });
    assert.ok(url.pathname.endsWith(".getPostThread"));
    return Response.json({ thread: thread(rootPost, [thread(alien), thread(directPost, replies), thread(directPost)]) });
  };
}

async function setup(t) {
  const db = sqliteD1({ schema });
  t.after(() => db.cleanup());
  await db.prepare("INSERT INTO creator_workspaces(id,name) VALUES(?, 'Fixture')").bind(workspace).run();
  await db.prepare("INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,'owner'),(?,'editor','editor')")
    .bind(workspace, owner, workspace).run();
  await db.prepare(`INSERT INTO creator_share_calendar_items
    (id,workspace_id,channel,caption,asset_kind,bluesky_asset,created_by,updated_by,created_at,updated_at)
    VALUES(?1,?2,'bluesky','Editable calendar caption','portfolio','{}',?3,?3,?4,?4)`)
    .bind(item, workspace, owner, now).run();
  await db.prepare(`INSERT INTO creator_share_deliveries
    (idempotency_key,item_id,workspace_id,channel,approval_revision,account_handle,account_did,
    binding_hash,text_hash,rkey,state,provider_uri,provider_cid,permalink,published_at,created_at,updated_at)
    VALUES('test-audience-delivery-key',?1,?2,'bluesky',3,'owner.example',?3,?4,?4,'original',
    'published',?5,?6,'https://bsky.app/',?7,?7,?7)`)
    .bind(item, workspace, self, "0".repeat(64), root.uri, root.cid, now).run();
  return db;
}

test("public conversation binds the exact receipt, suppresses unrelated replies and preserves unknown states", async (t) => {
  const db = await setup(t);
  assert.equal(await audienceWorkspace(db, owner), workspace);
  assert.equal(await audienceWorkspace(db, "editor"), null);
  await assert.rejects(audienceWorkspace(db, "editor", workspace), { status: 404 });
  const list = await listAudiencePosts(db, workspace, provider());
  assert.equal(list.posts[0].text, original.record.text);
  assert.equal(list.posts[0].counts.reposts, null);
  const data = await readAudienceConversation(db, owner, workspace, target, provider({ replies: [thread(response)] }));
  assert.equal(data.likes.people.length, 1);
  assert.deepEqual(data.replies.map((entry) => [entry.uri, entry.answeredOnBluesky]), [[direct.uri, true]]);
  assert.equal(data.replies[0].responses[0].uri, response.uri);
  const stale = await readAudienceConversation(db, owner, workspace, target, provider({ rootPost: { ...original, cid: "changed" } }));
  assert.equal(stale.replies, null);
  assert.equal(stale.likes, null);
  assert.equal(stale.post.counts, null);
  const offline = await listAudiencePosts(db, workspace, provider({ fail: true }));
  assert.equal(offline.posts[0].counts, null);
  await assert.rejects(readAudienceConversation(db, owner, workspace, { ...target, approval: 2 }, provider()), { status: 404 });
});

test("private follow-up state persists per owner and rejects stale writes and changed replies", async (t) => {
  const db = await setup(t);
  const [current] = (await readAudienceConversation(db, owner, workspace, target, provider())).replies;
  const input = { ...target, threadVersion: current.threadVersion, triage: emptyTriage, replyUri: direct.uri, replyCid: direct.cid, revision: 0,
    requestId: crypto.randomUUID(), status: "waiting", draft: "Try the project page.", note: "Asked where to try it." };
  const first = await saveAudienceWork(db, owner, workspace, input, provider());
  assert.equal(first.revision, 1);
  assert.deepEqual(await saveAudienceWork(db, owner, workspace, input, provider()), first);
  await assert.rejects(saveAudienceWork(db, owner, workspace, { ...input, draft: "Different." }, provider()), { status: 409 });
  const next = { ...input, revision: 1, requestId: crypto.randomUUID(), status: "done" };
  const updated = await saveAudienceWork(db, owner, workspace, next, provider());
  assert.equal(updated.revision, 2);
  await assert.rejects(saveAudienceWork(db, owner, workspace, input, provider()), { status: 409 });
  const state = await readAudienceConversation(db, owner, workspace, target, provider());
  const otherOwner = await readAudienceConversation(db, "another-owner", workspace, target, provider());
  assert.deepEqual(state.replies[0].work, updated);
  assert.equal(otherOwner.replies[0].work, null);
  const changed = provider({ directPost: { ...reply, cid: "new-reply-cid" } });
  const stale = await readAudienceConversation(db, owner, workspace, target, changed);
  assert.deepEqual(stale.replies[0].work, { ...updated, status: "needs_reply", draft: "", sourceChanged: true,
    earlierDraft: input.draft, triage: { ...emptyTriage, unread: true } });
  await assert.rejects(saveAudienceWork(db, owner, workspace, { ...next, revision: 2, requestId: crypto.randomUUID(),
    threadVersion: stale.replies[0].threadVersion, replyCid: "new-reply-cid" }, changed), { status: 409 });
  await assert.rejects(saveAudienceWork(db, owner, workspace, { ...next, revision: 2 }, changed), { status: 409 });
});

test("inbox collects only visible replies on recent receipts and distinguishes missing checks from zero", async (t) => {
  const db = await setup(t);
  const filled = await readAudienceInbox(db, owner, workspace, provider());
  assert.equal(filled.uncheckedPosts, 0);
  assert.equal(filled.replies[0].reply.uri, direct.uri);
  assert.equal(audienceReplyStatus(filled.replies[0].reply), "needs_reply");
  const answered = await readAudienceInbox(db, owner, workspace, provider({ replies: [thread(response)] }));
  const answeredReply = answered.replies[0].reply;
  assert.equal(audienceReplyStatus(answeredReply), "done");
  const partial = await readAudienceInbox(db, owner, workspace, provider({ replies: [thread({ ...response, replyCount: 1 })] }));
  assert.equal(partial.replies[0].reply.partial, true);
  assert.equal(audienceReplyStatus(partial.replies[0].reply), "needs_reply");
  const saved = { status: "needs_reply", revision: 1, draft: "A reply draft", note: "", sourceChanged: false };
  assert.equal(audienceReplyStatus({ ...answeredReply, work: saved }), "needs_reply");
  assert.equal(audienceReplyStatus({ ...answeredReply, work: { ...saved, status: "waiting" } }), "waiting");
  const silent = provider({ rootPost: { ...original, replyCount: 0 } });
  const empty = await readAudienceInbox(db, owner, workspace, (url, options) => {
    assert.ok(url.pathname.endsWith(".getPosts"));
    return silent(url, options);
  });
  assert.deepEqual(empty.replies, []);
  assert.equal(empty.uncheckedPosts, 0);
  const redacted = await readAudienceInbox(db, owner, workspace, provider({ directPost: alien }));
  assert.equal(redacted.uncheckedPosts, 1);
  assert.deepEqual(redacted.replies, []);
  const unavailable = await readAudienceInbox(db, owner, workspace, provider({ fail: true }));
  assert.equal(unavailable.uncheckedPosts, 1);
  assert.deepEqual(unavailable.replies, []);
});

test("a new follow-up breaks snooze and reopens once, even if the provider replays or withdraws an event", async (t) => {
  const db = await setup(t);
  const first = provider({ replies: [thread(response)] });
  const follow = post(ref(other, "follow"), other, "One more question?", { root, parent: ref(self, "answer") });
  const incoming = provider({ replies: [thread(response, [thread(follow), thread(follow), thread(alien)])] });
  const read = async (feed) => (await readAudienceInbox(db, owner, workspace, feed)).replies[0].reply;
  const input = { ...target, replyUri: direct.uri, replyCid: direct.cid, revision: 0,
    requestId: crypto.randomUUID(), status: "done", draft: "Private draft", note: "Secret note",
    threadVersion: (await read(first)).threadVersion, triage: { ...emptyTriage, assigned: true, pinned: true,
      tag: "support", snoozeUntil: "2030-01-01T01:00:00.000Z" } };
  await assert.rejects(saveAudienceWork(db, "editor", workspace, input, first), { status: 409 });
  await saveAudienceWork(db, owner, workspace, input, first);
  assert.deepEqual((await read(first)).work.triage, input.triage);
  const latest = await read(incoming);
  assert.equal(latest.responses.length, 2);
  assert.equal(latest.responses[1].parentUri, response.uri);
  assert.equal(latest.work.newIncoming, true);
  assert.equal(latest.work.triage.snoozeUntil, null);
  assert.equal(latest.work.triage.unread, true);
  assert.equal(audienceReplyStatus(latest), "needs_reply");
  const close = { ...input, requestId: crypto.randomUUID(), revision: 1, triage: emptyTriage };
  await assert.rejects(saveAudienceWork(db, owner, workspace, close, incoming), { status: 409 });
  close.threadVersion = latest.threadVersion;
  await saveAudienceWork(db, owner, workspace, close, incoming);
  const agent = await readAudienceConversation(db, null, workspace, target, incoming);
  assert.equal(agent.replies[0].work, null);
  assert.doesNotMatch(JSON.stringify(agent), /Private draft|Secret note|snoozeUntil/);
  const removed = await read(first);
  assert.doesNotMatch(JSON.stringify(removed), /One more question/);
  await saveAudienceWork(db, owner, workspace, { ...close, requestId: crypto.randomUUID(),
    revision: 2, threadVersion: removed.threadVersion }, first);
  const replay = await read(incoming);
  assert.equal(audienceReplyStatus(replay), "done");
  assert.equal(replay.work.triage.unread, false);
  assert.equal(replay.work.revision, 3);
  const row = await db.prepare("SELECT * FROM creator_bluesky_audience_work").first();
  assert.doesNotMatch(JSON.stringify(row), /One more question|Where do I try it/);
  assert.equal((await readAudienceInbox(db, owner, workspace, provider({ fail: true }))).uncheckedPosts, 1);
  assert.equal((await read(first)).work.note, input.note);
});

test("all branches must be answered before a thread can automatically leave To reply", async (t) => {
  const db = await setup(t);
  const open = post(ref(other, "second"), other, "Any news?", { root, parent: direct });
  open.replyCount = 0;
  const feed = provider({ replies: [thread(open), thread(response)] });
  const first = (await readAudienceInbox(db, owner, workspace, feed)).replies[0].reply;
  const reordered = (await readAudienceInbox(db, owner, workspace, provider({
    replies: [thread(response), thread(open)],
  }))).replies[0].reply;
  assert.equal(first.threadVersion, reordered.threadVersion);
  assert.equal(audienceReplyStatus(first), "needs_reply");
  assert.equal(audienceReplyStatus(reordered), "needs_reply");
});

test("native owner routes and expiring public-only MCP reads cannot exchange credentials", async (t) => {
  const db = await setup(t);
  const { registerHooks } = await import("node:module");
  const cloud = "data:text/javascript,export const env={}";
  const { env } = await import(cloud);
  env.DB = db;
  const hook = registerHooks({ resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers") return { url: cloud, shortCircuit: true };
    return next(specifier, context);
  } });
  t.after(() => hook.deregister());
  const { createPlugin } = await import("../src/plugins/audience.ts");
  const { routes } = createPlugin({ adminEntry: "fictional" });
  const token = "ec_pat_" + crypto.randomUUID();
  const digest = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))).toString("base64url");
  await db.prepare("CREATE TABLE _emdash_api_tokens (id, user_id, token_hash, name, scopes, expires_at)").run();
  await db.prepare("INSERT INTO _emdash_api_tokens VALUES('fictional',?,?,'audience',?,?)")
    .bind(owner, digest, '["mcp:tools:composer-audience"]', new Date(Date.now() + 60000).toISOString()).run();
  const ctx = { user: { role: 50, id: owner }, input: target, request: new Request("https://fixture.example") };
  const mcp = { ...ctx, request: new Request(ctx.request, { headers: { Authorization: "Bearer " + token } }) };
  t.mock.method(globalThis, "fetch", provider());
  await assert.rejects(routes.read.handler({ ...ctx, user: undefined }), { status: 403 });
  await assert.rejects(routes.read.handler({ ...ctx, user: { id: "editor", role: 50 } }), { status: 404 });
  await assert.rejects(routes.agentRead.handler(ctx), { status: 403 });
  await assert.rejects(routes.read.handler(mcp), { status: 403 });
  const source = await routes.read.handler(ctx);
  const input = { ...target, replyUri: direct.uri, replyCid: direct.cid, revision: 0,
    requestId: crypto.randomUUID(), status: "waiting", draft: "Secret draft", note: "Secret note",
    threadVersion: source.replies[0].threadVersion, triage: emptyTriage };
  await assert.rejects(routes.save.handler({ ...mcp, input }), { status: 403 });
  await routes.save.handler({ ...ctx, input });
  assert.equal((await routes.read.handler(ctx)).replies[0].work.draft, input.draft);
  const publicReply = (await routes.agentRead.handler(mcp)).replies[0];
  assert.equal(publicReply.work, null);
  assert.equal(publicReply.uri, direct.uri);
  await db.prepare("DELETE FROM _emdash_api_tokens").run();
  await assert.rejects(routes.agentRead.handler(mcp), { status: 403 });
});
