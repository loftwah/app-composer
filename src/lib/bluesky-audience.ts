import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { isBlueskyDid } from "./bluesky-account.ts";
import {
  audienceTriage, emptyTriage, audienceLimit, type AudienceActor, type AudienceConversation, type AudienceInbox, type AudienceList,
  type AudienceMessage, type AudiencePost, type AudienceReply, type AudienceSave,
  type AudienceStatus, type AudienceTarget, type AudienceWork,
} from "./bluesky-audience-contract.ts";
import { readBoundedJson } from "./share-catalogue-asset.ts";

const publicView = "https://public.api.bsky.app/xrpc/app.bsky.feed.";
const postCollection = "app.bsky.feed.post";
const recordKey = /^[a-zA-Z0-9_~:-][a-zA-Z0-9._~:-]{0,511}$/;
const handle = /^[a-zA-Z0-9][a-zA-Z0-9.-]{1,252}$/;
const likeLimit = 40;

export class AudienceError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Delivery = {
  idempotency_key: string;
  item_id: string;
  approval_revision: number;
  account_handle: string;
  account_did: string;
  rkey: string;
  provider_uri: string;
  provider_cid: string;
  published_at: string;
};
type SavedWork = {
  reply_uri: string;
  reply_cid: string;
  status: AudienceStatus;
  note: string;
  draft: string;
  revision: number;
  request_id: string;
  updated_at: string;
  triage_json: string | null;
};

const profile = z.object({ did: z.custom<string>(isBlueskyDid), handle: z.string().regex(handle) });
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional().catch(undefined);
const postView = z.object({
  uri: z.string().max(1024),
  cid: z.string().min(1).max(256),
  author: profile,
  record: z.object({
    $type: z.literal(postCollection),
    createdAt: z.string().datetime({ offset: true }).optional().catch(undefined),
    text: z.string().max(3000),
    reply: z.object({
      parent: z.object({ uri: z.string().max(1024), cid: z.string().max(256) }),
      root: z.object({ uri: z.string().max(1024), cid: z.string().max(256) }),
    }).optional(),
  }),
  indexedAt: z.string().datetime({ offset: true }),
  likeCount: count,
  replyCount: count,
  repostCount: count,
  quoteCount: count,
});
const threadView = z.object({
  $type: z.literal("app.bsky.feed.defs#threadViewPost"),
  post: postView,
  replies: z.array(z.unknown()).max(1000).optional(),
});
type PublicPost = z.infer<typeof postView>;

function splitUri(uri: string) {
  const parts = /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/.exec(uri);
  if (!parts || !isBlueskyDid(parts[1]) || !recordKey.test(parts[2])) return null;
  return { did: parts[1], key: parts[2] };
}

function profileUrl(did: string) {
  return `https://bsky.app/profile/${did}`;
}
function actor(author: z.infer<typeof profile>): AudienceActor {
  return { ...author, profileUrl: profileUrl(author.did) };
}
function validReceipt(receipt: Delivery) {
  const ref = splitUri(receipt.provider_uri);
  return ref?.did === receipt.account_did && ref.key === receipt.rkey;
}
function matches(receipt: Delivery, post: PublicPost) {
  return post.uri === receipt.provider_uri && post.cid === receipt.provider_cid &&
    post.author.did === receipt.account_did;
}

async function appView(path: "getPosts" | "getPostThread" | "getLikes", params: URLSearchParams, fetcher: typeof fetch) {
  const url = new URL(publicView + path);
  url.search = params.toString();
  const signal = AbortSignal.timeout(6_000);
  const response = await fetcher(url, {
    headers: { accept: "application/json" }, signal, redirect: "manual", cache: "no-store",
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Bluesky public data is unavailable.");
  }
  return readBoundedJson(response, signal, 1_048_576);
}

export async function audienceWorkspace(db: D1Database, owner: string, workspace?: string) {
  const row = workspace
    ? await db.prepare("SELECT workspace_id FROM creator_members WHERE user_id=? AND role='owner' AND workspace_id=?")
      .bind(owner, workspace).first<{ workspace_id: string }>()
    : await db.prepare("SELECT workspace_id FROM creator_members WHERE user_id=? AND role='owner' ORDER BY created_at, workspace_id LIMIT 1")
      .bind(owner).first<{ workspace_id: string }>();
  if (workspace && !row) throw new AudienceError("This workspace is unavailable.", 404);
  return row?.workspace_id ?? null;
}

const published = `SELECT idempotency_key, item_id, approval_revision, account_handle,
  account_did, rkey, provider_uri, provider_cid, published_at
  FROM creator_share_deliveries WHERE workspace_id=? AND channel='bluesky' AND state='published'`;

function toPost(receipt: Delivery, post?: PublicPost): AudiencePost {
  return {
    item: receipt.item_id,
    approval: receipt.approval_revision,
    account: receipt.account_handle,
    accountDid: receipt.account_did,
    uri: receipt.provider_uri,
    cid: receipt.provider_cid,
    publishedAt: receipt.published_at,
    permalink: `${profileUrl(receipt.account_did)}/post/${receipt.rkey}`,
    text: post?.record.text ?? null,
    counts: post ? {
      likes: post.likeCount ?? null,
      replies: post.replyCount ?? null,
      reposts: post.repostCount ?? null,
      quotes: post.quoteCount ?? null,
    } : null,
  };
}

async function recentAudiencePosts(db: D1Database, workspace: string | null, fetcher: typeof fetch) {
  if (!workspace) return [];
  const { results } = await db.prepare(`${published} ORDER BY published_at DESC, item_id, approval_revision LIMIT ?`)
    .bind(workspace, audienceLimit).all<Delivery>();
  const owned = results.filter(validReceipt);
  const params = new URLSearchParams();
  for (const uri of new Set(owned.map((row) => row.provider_uri))) params.append("uris", uri);
  const payload = params.size ? await appView("getPosts", params, fetcher).catch(() => null) : null;
  const parsed = z.object({ posts: z.array(z.unknown()).max(audienceLimit) }).safeParse(payload);
  const views = parsed.success ? parsed.data.posts.flatMap((entry) => {
    const result = postView.safeParse(entry);
    return result.success ? [result.data] : [];
  }) : [];
  return owned.map((receipt) => ({
    receipt,
    post: toPost(receipt, views.find((view) => matches(receipt, view))),
  }));
}

export async function listAudiencePosts(db: D1Database, workspace: string | null, fetcher = globalThis.fetch): Promise<AudienceList> {
  const recent = await recentAudiencePosts(db, workspace, fetcher);
  return { workspace, checkedAt: new Date().toISOString(), posts: recent.map(({ post }) => post) };
}

function message(post: PublicPost): AudienceMessage | null {
  const ref = splitUri(post.uri);
  const link = post.record.reply;
  if (!link || !ref || ref.did !== post.author.did) return null;
  return {
    parentUri: link.parent.uri,
    createdAt: post.record.createdAt ?? null,
    uri: post.uri, cid: post.cid, actor: actor(post.author), text: post.record.text, indexedAt: post.indexedAt,
    permalink: `${profileUrl(ref.did)}/post/${ref.key}`,
  };
}

function children(entries: unknown[] | undefined, parent: PublicPost, root: PublicPost) {
  const seen = new Set<string>();
  return (entries ?? []).flatMap((entry) => {
    const result = threadView.safeParse(entry);
    if (!result.success) return [];
    const { post, replies } = result.data;
    const link = post.record.reply;
    const entryMessage = message(post);
    if (!entryMessage || seen.has(post.uri) || post.uri === root.uri || post.uri === parent.uri ||
      link?.parent.uri !== parent.uri || link.parent.cid !== parent.cid ||
      link.root.uri !== root.uri || link.root.cid !== root.cid) return [];
    seen.add(post.uri);
    return [{ post, replies, message: entryMessage }];
  });
}

// Keep fingerprints of acknowledged events, never a copy of remote text.
// Sorting excludes presentation order from the optimistic concurrency check.
async function fingerprint(value: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
}

async function timeline(entry: ReturnType<typeof children>[number], root: PublicPost) {
  const seen = new Set([root.uri, entry.post.uri]);
  const responses: AudienceMessage[] = [];
  let partial = false;
  function visit(parent: typeof entry, depth: number) {
    const nested = depth >= 6 ? [] : children(parent.replies, parent.post, root);
    if ((parent.post.replyCount ?? 0) > nested.length || nested.length < (parent.replies?.length ?? 0))
      partial = true;
    for (const child of nested) {
      if (seen.has(child.post.uri)) continue;
      seen.add(child.post.uri);
      responses.push(child.message);
      visit(child, depth + 1);
    }
  }
  visit(entry, 1);
  responses.sort((a, b) => Date.parse(a.indexedAt) - Date.parse(b.indexedAt));
  const incoming = responses.filter((event) => event.actor.did !== root.author.did);
  const ids = await Promise.all(incoming.map(({ uri, cid }) => fingerprint([uri, cid])));
  const threadVersion = await fingerprint([root.uri, root.cid, entry.post.uri, entry.post.cid,
    responses.map(({ uri, cid, parentUri }) => [uri, cid, parentUri]).sort(([a], [b]) => a < b ? -1 : 1)]);
  return { ids, threadVersion, responses, partial };
}

function ledger(row: SavedWork) {
  return row.triage_json ? z.object({ triage: audienceTriage, seen: z.array(z.string()) })
    .parse(JSON.parse(row.triage_json)) : { triage: emptyTriage, seen: [] };
}

function toWork(row: SavedWork, cid: string, ids: string[]): AudienceWork {
  const sourceChanged = row.reply_cid !== cid;
  const { triage, seen } = ledger(row);
  const acknowledged = new Set(seen);
  const newIncoming = ids.some((id) => !acknowledged.has(id));
  const reopen = sourceChanged || newIncoming;
  return {
    status: reopen ? "needs_reply" : row.status,
    note: row.note,
    draft: sourceChanged ? "" : row.draft,
    ...(sourceChanged && row.draft ? { earlierDraft: row.draft } : {}),
    revision: row.revision,
    sourceChanged, newIncoming, savedAt: row.updated_at,
    triage: reopen ? { ...triage, unread: true, snoozeUntil: null } : triage,
  };
}

async function receiptFor(db: D1Database, workspace: string, target: AudienceTarget) {
  const receipt = await db.prepare(`${published} AND item_id=? AND approval_revision=?`)
    .bind(workspace, target.item, target.approval).first<Delivery>();
  if (!receipt || !validReceipt(receipt)) throw new AudienceError("Published post unavailable.", 404);
  return receipt;
}

async function readThread(receipt: Delivery, fetcher: typeof fetch) {
  const params = new URLSearchParams({ uri: receipt.provider_uri, depth: "6", parentHeight: "0" });
  const payload = await appView("getPostThread", params, fetcher).catch(() => null);
  const parsed = z.object({ thread: threadView }).safeParse(payload);
  return parsed.success && matches(receipt, parsed.data.thread.post) ? parsed.data.thread : null;
}

const publicLikes = z.object({ uri: z.string(), cid: z.string().optional(), cursor: z.string().optional(),
  likes: z.array(z.object({ actor: profile })).max(likeLimit) });

async function readLikes(receipt: Delivery, fetcher: typeof fetch) {
  const params = new URLSearchParams({ uri: receipt.provider_uri, cid: receipt.provider_cid, limit: String(likeLimit) });
  const payload = await appView("getLikes", params, fetcher).catch(() => null);
  const parsed = publicLikes.safeParse(payload);
  if (!parsed.success || parsed.data.uri !== receipt.provider_uri ||
    (parsed.data.cid !== undefined && parsed.data.cid !== receipt.provider_cid)) return null;
  const people = [...new Map(parsed.data.likes.map(({ actor: author }) => [author.did, actor(author)])).values()];
  return { people, hasMore: Boolean(parsed.data.cursor) };
}

function directReplies(thread: z.infer<typeof threadView>, receipt: Delivery) {
  return children(thread.replies, thread.post, thread.post)
    .filter((entry) => entry.post.author.did !== receipt.account_did);
}

async function readReplies(db: D1Database, owner: string | null, receipt: Delivery, fetcher: typeof fetch) {
  const thread = await readThread(receipt, fetcher);
  if (!thread) return null;
  if ((thread.post.replyCount ?? 0) > 0 && !children(thread.replies, thread.post, thread.post).length) return null;
  const { results } = owner === null ? { results: [] } : await db.prepare(
    `SELECT reply_uri, reply_cid, status, note, draft, revision, request_id, updated_at, triage_json FROM creator_bluesky_audience_work
      WHERE delivery_key=? AND owner_id=?`,
  ).bind(receipt.idempotency_key, owner).all<SavedWork>();
  const work = new Map(results.map((row) => [row.reply_uri, row]));
  const replies = await Promise.all(directReplies(thread, receipt).map(async (entry): Promise<AudienceReply> => {
    const { responses, ids, threadVersion, partial } = await timeline(entry, thread.post);
    const saved = work.get(entry.message.uri);
    const parents = new Set(responses.map((response) => response.parentUri));
    const leaves = responses.filter((response) => !parents.has(response.uri));
    return {
      ...entry.message, responses, threadVersion, partial, answeredOnBluesky: leaves.length > 0 &&
        leaves.every((leaf) => leaf.actor.did === receipt.account_did),
      work: saved ? toWork(saved, entry.message.cid, ids) : null,
    };
  }));
  return { post: toPost(receipt, thread.post), replies };
}

export async function readAudienceInbox(db: D1Database, owner: string, workspace: string | null,
  fetcher = globalThis.fetch): Promise<AudienceInbox> {
  const recent = await recentAudiencePosts(db, workspace, fetcher);
  const conversations = await Promise.all(recent.map(async ({ receipt, post }) => {
    // AppView can omit a counter. Keep that distinct from a confirmed zero.
    const replies = post.counts?.replies;
    if (replies === 0) return { post, replies: [] };
    if (replies == null) return { post, replies: null };
    const conversation = await readReplies(db, owner, receipt, fetcher);
    return conversation ?? { post, replies: null };
  }));
  return {
    workspace,
    checkedAt: new Date().toISOString(),
    posts: conversations.map(({ post }) => post),
    replies: conversations.flatMap(({ post, replies }) => (replies ?? []).map((reply) => ({ post, reply })))
      .sort((a, b) => Date.parse(b.reply.indexedAt) - Date.parse(a.reply.indexedAt)),
    uncheckedPosts: conversations.filter(({ replies }) => replies === null).length,
  };
}

export async function readAudienceConversation(db: D1Database, owner: string | null, workspace: string, target: AudienceTarget,
  fetcher = globalThis.fetch): Promise<AudienceConversation> {
  const receipt = await receiptFor(db, workspace, target);
  const [conversation, likes] = await Promise.all([readReplies(db, owner, receipt, fetcher), readLikes(receipt, fetcher)]);
  return {
    workspace, post: conversation?.post ?? toPost(receipt), checkedAt: new Date().toISOString(),
    replies: conversation?.replies ?? null, likes: conversation ? likes : null,
  };
}

export async function saveAudienceWork(db: D1Database, owner: string, workspace: string, input: AudienceSave,
  fetcher = globalThis.fetch): Promise<AudienceWork> {
  const receipt = await receiptFor(db, workspace, input);
  const thread = await readThread(receipt, fetcher);
  if (!thread) throw new AudienceError("Bluesky could not verify this conversation. Try again.", 503);
  const target = directReplies(thread, receipt).find(({ message }) => message.uri === input.replyUri);
  if (!target || target.message.cid !== input.replyCid)
    throw new AudienceError("That reply changed or is unavailable. Refresh the conversation.", 409);

  const { ids, threadVersion } = await timeline(target, thread.post);
  if (threadVersion !== input.threadVersion)
    throw new AudienceError("The conversation changed. Keep your draft and refresh before saving.", 409);
  const current = () => db.prepare(`SELECT reply_uri, reply_cid, status, note, draft, revision, request_id, updated_at, triage_json
    FROM creator_bluesky_audience_work WHERE delivery_key=? AND owner_id=? AND reply_uri=?`)
    .bind(receipt.idempotency_key, owner, input.replyUri).first<SavedWork>();
  const previous = await current();
  const isRetry = (row: SavedWork | null) => row?.request_id === input.requestId &&
    row.revision === input.revision + 1 && row.reply_cid === input.replyCid &&
    JSON.stringify(ledger(row).triage) === JSON.stringify(input.triage) &&
    row.status === input.status && row.note === input.note && row.draft === input.draft;
  if (previous && isRetry(previous)) return toWork(previous, input.replyCid, ids);
  const conflict = () => new AudienceError("This follow-up changed. Refresh it before saving.", 409);
  if (previous?.request_id === input.requestId || (previous?.revision ?? 0) !== input.revision) throw conflict();
  if (previous?.draft && previous.reply_cid !== input.replyCid && !input.replaceEarlierDraft)
    throw new AudienceError("Review the earlier draft before replacing it.", 409);
  const seen = [...new Set([...(previous ? ledger(previous).seen : []), ...ids])];
  if (seen.length > 8000) throw new AudienceError("Conversation history is full. Review on Bluesky.", 409);
  const triage = JSON.stringify({ triage: input.triage, seen });
  const now = new Date().toISOString();
  const member = "EXISTS (SELECT 1 FROM creator_members WHERE workspace_id=? AND user_id=? AND role='owner')";
  const result = previous
    ? await db.prepare(`UPDATE creator_bluesky_audience_work
      SET reply_cid=?, status=?, note=?, draft=?, revision=revision+1, request_id=?, updated_at=?, triage_json=?
      WHERE delivery_key=? AND owner_id=? AND reply_uri=? AND revision=? AND ${member}`)
      .bind(input.replyCid, input.status, input.note, input.draft, input.requestId, now, triage,
        receipt.idempotency_key, owner, input.replyUri, input.revision, workspace, owner).run()
    : await db.prepare(`INSERT INTO creator_bluesky_audience_work
      (delivery_key, owner_id, reply_uri, reply_cid, status, note, draft, revision, request_id, updated_at, triage_json)
      SELECT ?,?,?,?,?,?,?,1,?,?,? WHERE ${member} ON CONFLICT DO NOTHING`)
      .bind(receipt.idempotency_key, owner, input.replyUri, input.replyCid, input.status, input.note,
        input.draft, input.requestId, now, triage, workspace, owner).run();
  if (result.meta.changes !== 1) {
    const latest = await current();
    if (latest && isRetry(latest)) return toWork(latest, input.replyCid, ids);
    throw conflict();
  }
  return { status: input.status, note: input.note, draft: input.draft, revision: input.revision + 1, sourceChanged: false,
    newIncoming: false, triage: input.triage, savedAt: now };
}
