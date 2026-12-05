import test from "node:test";
import assert from "node:assert/strict";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";
import { audienceWorkspace, listAudiencePosts, readAudienceConversation, readAudienceInbox, saveAudienceWork } from "../src/lib/bluesky-audience.ts";

import { audienceReplyStatus } from "../src/lib/bluesky-audience-contract.ts";

const schema = ["0003_stacks.sql", "0031_share_calendar.sql", "0032_share_calendar_packages.sql",
  "0034_share_approvals.sql", "0035_bluesky_deliveries.sql",
  "0037_portfolio_no_stack.sql", "0055_bluesky_audience.sql"].map(migration).join("\n");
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
const response = post(ref(self, "answer"), self, "Here you go.", { root, parent: direct });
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
  const input = { ...target, replyUri: direct.uri, replyCid: direct.cid, revision: 0,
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
  assert.deepEqual(stale.replies[0].work, { revision: 2, note: input.note, status: "needs_reply", draft: "", sourceChanged: true });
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
  const saved = { status: "needs_reply", revision: 1, draft: "A reply draft", note: "", sourceChanged: false };
  assert.equal(audienceReplyStatus({ ...answeredReply, work: saved }), "done");
  assert.equal(audienceReplyStatus({ ...answeredReply, work: { ...saved, status: "waiting" } }), "waiting");
  const silent = provider({ rootPost: { ...original, replyCount: 0 } });
  const empty = await readAudienceInbox(db, owner, workspace, (url, options) => {
    assert.ok(url.pathname.endsWith(".getPosts"));
    return silent(url, options);
  });
  assert.deepEqual(empty.replies, []);
  assert.equal(empty.uncheckedPosts, 0);
  const unavailable = await readAudienceInbox(db, owner, workspace, provider({ fail: true }));
  assert.equal(unavailable.uncheckedPosts, 1);
  assert.deepEqual(unavailable.replies, []);
});
