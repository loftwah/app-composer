import "../styles/loading.css";
import { withFinder } from "./admin-finder";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "@tanstack/react-router";
import { Button } from "@cloudflare/kumo";
import type { PluginAdminExports } from "emdash";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  audienceApi, audienceList, audienceRead, audienceReplyStatus,
  type AudienceConversation, type AudienceInbox, type AudienceInboxReply, type AudiencePost,
  type AudienceStatus, type AudienceTarget, type AudienceWork,
} from "../lib/bluesky-audience-contract";
import { bindControlMaterial } from "../browser/control-material.ts";
import "./audience-admin.css";

const melbourne = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Melbourne",
});
const shortDate = new Intl.DateTimeFormat("en-AU", {
  day: "numeric", month: "short", timeZone: "Australia/Melbourne",
});
const folders = [
  { id: "needs_reply", label: "To reply" },
  { id: "waiting", label: "Waiting" },
  { id: "done", label: "Done" },
  { id: "posts", label: "Post activity" },
] as const;
type Folder = (typeof folders)[number]["id"];

async function call<T>(action: string, body: string, signal?: AbortSignal) {
  const response = await apiFetch(`${audienceApi}/${action}`, {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body, signal,
  });
  return parseApiResponse<T>(response, "Audience inbox is unavailable. Try again.");
}

function failure(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function useAudienceResource<T>(action: string, body: string | null, refresh: number) {
  const [result, setResult] = useState<{ body: string; value: T }>();
  const [outcome, setOutcome] = useState<{ key: string; error?: string }>();
  const key = body ? `${body}:${refresh}` : "";
  useEffect(() => {
    if (!body) return;
    const abort = new AbortController();
    void call<T>(action, body, abort.signal).then(
      (value) => {
        if (abort.signal.aborted) return;
        setResult({ body, value });
        setOutcome({ key });
      },
      (error) => { if (!abort.signal.aborted) setOutcome({ key, error: failure(error) }); },
    );
    return () => abort.abort();
  }, [action, body, key]);
  return {
    value: body && result?.body === body ? result.value : undefined,
    loading: Boolean(body && outcome?.key !== key),
    error: outcome?.key === key ? outcome.error : undefined,
    update: (apply: (value: T) => T) => setResult((current) => (
      current && current.body === body ? { ...current, value: apply(current.value) } : current
    )),
  };
}

function countLabel(count: number | null, singular: string, plural: string) {
  return `${count ?? "–"} ${count === 1 ? singular : plural}`;
}

function metrics(post: AudiencePost) {
  if (!post.counts) return "Activity unavailable";
  const { replies, likes, reposts, quotes } = post.counts;
  return [
    countLabel(replies, "reply", "replies"), countLabel(likes, "like", "likes"),
    countLabel(reposts, "repost", "reposts"), countLabel(quotes, "quote", "quotes"),
  ].join(" · ");
}

function format(value: string, formatter = melbourne) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : formatter.format(date);
}

const postKey = (post: AudiencePost | AudienceTarget) => `${post.item}:${post.approval}`;
const replyKey = ({ post, reply }: AudienceInboxReply) => `${postKey(post)}:${reply.uri}`;

function ReplyDetail({ entry, target, busy, onSaving, onSave }: {
  entry: AudienceInboxReply;
  target: AudienceTarget;
  busy: boolean;
  onSaving: (saving: boolean) => void;
  onSave: (work: AudienceWork) => void;
}) {
  const { post, reply } = entry;
  const savedRevision = reply.work?.revision ?? 0;
  const [draftRevision, setDraftRevision] = useState(savedRevision);
  const [status, setStatus] = useState<AudienceStatus>(audienceReplyStatus(reply));
  const [draft, setDraft] = useState(reply.work?.draft ?? "");
  const [note, setNote] = useState(reply.work?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || savedRevision !== draftRevision) return;
    setNotice("");
    setError("");
    setSaving(true);
    onSaving(true);
    try {
      const work = await call<AudienceWork>("save", JSON.stringify({
        ...target, replyUri: reply.uri, replyCid: reply.cid, revision: draftRevision,
        requestId: crypto.randomUUID(), status, note, draft,
      }));
      setDraftRevision(work.revision);
      setDraft(work.draft);
      setNote(work.note);
      onSave(work);
      setNotice("Follow-up saved.");
    } catch (err) {
      setError(failure(err));
    } finally {
      setSaving(false);
      onSaving(false);
    }
  }

  async function copyDraft() {
    setNotice("");
    setError("");
    try {
      await navigator.clipboard.writeText(draft.trim());
      setNotice("Draft copied. Paste it into your reply on Bluesky.");
    } catch {
      setError("Select and copy the text from your draft.");
    }
  }

  return <>
    <header className="aud-detail-head">
      <div>
        <h2><a href={reply.actor.profileUrl} target="_blank" rel="noreferrer">@{reply.actor.handle}</a></h2>
        <time dateTime={reply.indexedAt}>{format(reply.indexedAt)}</time>
      </div>
      <a className="aud-reply-link" href={reply.permalink} target="_blank" rel="noreferrer">Reply on Bluesky</a>
    </header>
    <p className="aud-message" dir="auto">{reply.text || "Open on Bluesky to see the reply."}</p>
    {reply.answeredOnBluesky && <p className="aud-muted">You replied on Bluesky.</p>}
    <details className="aud-context">
      <summary>Original post and follow-ups</summary>
      <a href={post.permalink} target="_blank" rel="noreferrer">View original post</a>
      {post.text && <p className="aud-message" dir="auto">{post.text}</p>}
      <ul className="aud-follow-ups">
        {reply.responses.map((response) => <li key={response.uri}>
          <a href={response.permalink} target="_blank" rel="noreferrer">@{response.actor.handle}</a>
          <p dir="auto">{response.text || "Open on Bluesky to see the follow-up."}</p>
        </li>)}
      </ul>
    </details>
    <form className="aud-form" onSubmit={save}>
      <fieldset disabled={saving}>
        {reply.work?.sourceChanged && <p>The reply changed. Read it again before using your note.</p>}
        <label>Draft a reply
          <textarea rows={3} maxLength={3000} value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <details open={note ? true : undefined}>
          <summary>Private note</summary>
          <textarea aria-label="Private note" rows={2} maxLength={1000} value={note}
            onChange={(event) => setNote(event.target.value)} />
        </details>
        <label className="aud-status-field">Move to
          <select value={status} onChange={(event) => setStatus(event.target.value as AudienceStatus)}>
            {folders.filter(({ id }) => id !== "posts").map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <div className="aud-actions">
          <Button type="submit" variant="primary" disabled={busy || savedRevision !== draftRevision}>
            {saving ? "Saving…" : "Save follow-up"}
          </Button>
          {draft.trim() && <Button type="button" variant="secondary" onClick={copyDraft}>Copy draft</Button>}
        </div>
      </fieldset>
    </form>
    {savedRevision !== draftRevision && <div className="aud-notice aud-actions">
      <p role="status">A newer follow-up was saved.</p>
      <Button type="button" variant="secondary" onClick={() => {
        setDraftRevision(savedRevision);
        setStatus(audienceReplyStatus(reply));
        setDraft(reply.work?.draft ?? "");
        setNote(reply.work?.note ?? "");
        setError("");
      }}>Load saved follow-up</Button>
    </div>}
    {notice && <p role="status" className="aud-notice">{notice}</p>}
    {error && <p role="alert" className="aud-error">{error}</p>}
  </>;
}

function PostedDetail({ conversation, openReply }: {
  conversation: AudienceConversation;
  openReply: (entry: AudienceInboxReply) => void;
}) {
  const { post, replies, likes } = conversation;
  return <>
    <header className="aud-detail-head">
      <div>
        <h2>Post activity</h2>
        <time dateTime={post.publishedAt}>{format(post.publishedAt)}</time>
      </div>
      <a href={post.permalink} target="_blank" rel="noreferrer">View post on Bluesky</a>
    </header>
    <p className="aud-message" dir="auto">{post.text ?? "Bluesky couldn't show this post."}</p>
    <p className="aud-muted">{metrics(post)}</p>
    <section className="aud-engagement">
      <h3>Replies</h3>
      {replies === null ? <p>Couldn't check replies. Try refreshing.</p> : !replies.length ?
        <p>No public replies yet.</p> : <ul className="aud-list">
          {replies.map((reply) => <li key={reply.uri}>
            <button className="aud-list-row" type="button" data-audience-row={replyKey({ post, reply })} onClick={() => openReply({ post, reply })}>
              <span className="aud-list-subject">@{reply.actor.handle}</span>
              <span className="aud-list-preview" dir="auto">{reply.text || "Open reply"}</span>
            </button>
          </li>)}
        </ul>}
    </section>
    <section className="aud-engagement">
      <h3>Likes</h3>
      {likes === null ? <p>Couldn't check likes. Try refreshing.</p> : !likes.people.length ?
        <p>No public likes yet.</p> : <ul className="aud-people">
          {likes.people.map((person) => <li key={person.did}>
            <a href={person.profileUrl} target="_blank" rel="noreferrer">@{person.handle}</a>
          </li>)}
        </ul>}
      {likes?.hasMore && <p className="aud-muted">Showing the 40 most recent public likes.</p>}
    </section>
  </>;
}

function WorkspaceInbox({ workspace, deepLink }: { workspace?: string; deepLink: AudienceTarget | null }) {
  const [folder, setFolder] = useState<Folder>(deepLink ? "posts" : "needs_reply");
  const [selectedPost, setSelectedPost] = useState<AudienceTarget | null>(deepLink);
  const [selectedReply, setSelectedReply] = useState<AudienceInboxReply>();
  const [refresh, setRefresh] = useState(0);
  const [saving, setSaving] = useState(false);
  const detailRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const focusAfterChange = useRef<{ pane: "list" | "detail"; row?: string } | null>(null);
  const materialRef = useRef<HTMLDivElement>(null);
  const solidRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (materialRef.current && solidRef.current) return bindControlMaterial(materialRef.current, solidRef.current);
  }, []);

  const inbox = useAudienceResource<AudienceInbox>("inbox", JSON.stringify({ workspace }), refresh);
  const activity = useAudienceResource<AudienceConversation>("read", selectedPost ? JSON.stringify(selectedPost) : null, refresh);
  const result = inbox.value;
  const entries = result?.replies ?? [];
  const posts = result?.posts ?? [];
  const activityValue = activity.value;
  const postReply = activityValue?.replies?.find((reply) => reply.uri === selectedReply?.reply.uri);
  const selected = selectedReply && (folder === "posts"
    ? activityValue && postReply && { post: activityValue.post, reply: postReply }
    : entries.find((entry) => replyKey(entry) === replyKey(selectedReply)));
  const shownReplies = entries.filter(({ reply }) => audienceReplyStatus(reply) === folder);
  const showingDetail = Boolean(selectedReply || (folder === "posts" && selectedPost));
  const hasListRows = folder === "posts" ? posts.length > 0 : shownReplies.length > 0;
  const visibleFolder = folders.find(({ id }) => id === folder)?.label ?? "To reply";

  useEffect(() => {
    const focus = focusAfterChange.current;
    if (!focus) return;
    focusAfterChange.current = null;
    const pane = focus.pane === "list" ? listRef.current : detailRef.current;
    const row = focus.row && pane
      ? Array.from(pane.querySelectorAll<HTMLButtonElement>("[data-audience-row]"))
          .find((button) => button.dataset.audienceRow === focus.row)
      : undefined;
    (row ?? pane)?.focus();
  }, [folder, selectedPost, selectedReply]);

  function switchFolder(next: Folder) {
    setFolder(next);
    setSelectedReply(undefined);
    setSelectedPost(null);
  }
  function openPost(post: AudiencePost) {
    focusAfterChange.current = { pane: "detail" };
    setSelectedPost({ workspace: result?.workspace ?? workspace, item: post.item, approval: post.approval });
    setSelectedReply(undefined);
  }
  function openReply(entry: AudienceInboxReply) {
    focusAfterChange.current = { pane: "detail" };
    setSelectedReply(entry);
  }
  function back() {
    focusAfterChange.current = {
      pane: selectedReply && selectedPost ? "detail" : "list",
      row: selectedReply ? replyKey(selectedReply) : selectedPost ? postKey(selectedPost) : undefined,
    };
    if (selectedReply) setSelectedReply(undefined);
    else setSelectedPost(null);
  }
  function updateReply(work: AudienceWork) {
    if (!selected) return;
    const update = (reply: AudienceInboxReply["reply"]) => (
      reply.uri === selected.reply.uri && reply.cid === selected.reply.cid && (reply.work?.revision ?? 0) < work.revision
        ? { ...reply, work } : reply
    );
    inbox.update((current) => ({ ...current, replies: current.replies.map((entry) =>
      postKey(entry.post) === postKey(selected.post) ? { ...entry, reply: update(entry.reply) } : entry) }));
    activity.update((current) => postKey(current.post) === postKey(selected.post)
      ? { ...current, replies: current.replies?.map(update) ?? null } : current);
  }

  return <section className="aud">
    <header className="aud-head">
      <div><h1>Audience inbox</h1><p>Bluesky replies and post activity</p></div>
      <Button variant="secondary" disabled={inbox.loading || activity.loading || saving} onClick={() => setRefresh((n) => n + 1)}>
        {inbox.loading || activity.loading ? "Checking Bluesky…" : "Refresh"}
      </Button>
    </header>
    <div className="aud-folder-frame composer-control-material" ref={materialRef}>
      <nav className="aud-folders" aria-label="Inbox views">
        {folders.map(({ id, label }) => {
          const count = id === "posts" ? undefined : entries.filter(({ reply }) => audienceReplyStatus(reply) === id).length;
          return <button key={id} type="button" aria-pressed={id === folder} onClick={() => switchFolder(id)}>
            {label}{count ? <span className="aud-count">{count}</span> : null}
          </button>;
        })}
      </nav>
      <button ref={solidRef} type="button" className="aud-solid" aria-label="Solid controls" aria-pressed={false} hidden>Solid</button>
    </div>
    {inbox.error && <p role="alert" className="aud-error">Couldn't refresh replies. {result ? "Showing the last check." : "Try refreshing."}</p>}
    {result && result.uncheckedPosts > 0 && <p role="status" className="aud-notice">
      Bluesky didn't return replies for {countLabel(result.uncheckedPosts, "post", "posts")}. Try refreshing.
    </p>}
    <div className={`aud-body${showingDetail ? " aud-open" : ""}${hasListRows || showingDetail ? " aud-split" : ""}`}>
      <section className="aud-queue" aria-label={visibleFolder} tabIndex={-1} ref={listRef}>
        {!result && inbox.loading && <p className="aud-placeholder" role="status" data-skeleton="rows">Checking for Bluesky replies…</p>}
        {folder === "posts" && posts.length > 0 && <ul className="aud-list">
          {posts.map((post) => <li key={postKey(post)}>
            <button type="button" className="aud-list-row" data-audience-row={postKey(post)} onClick={() => openPost(post)}
              aria-current={selectedPost && postKey(selectedPost) === postKey(post) ? "true" : undefined}>
              <span className="aud-list-subject" dir="auto">{post.text?.split("\n")[0] || "Published Bluesky post"}</span>
              <time dateTime={post.publishedAt}>{format(post.publishedAt, shortDate)}</time>
              <span className="aud-list-preview">{metrics(post)}</span>
            </button>
          </li>)}
        </ul>}
        {folder !== "posts" && shownReplies.length > 0 && <ul className="aud-list">
          {shownReplies.map((entry) => <li key={replyKey(entry)}>
            <button type="button" className="aud-list-row" data-audience-row={replyKey(entry)} onClick={() => openReply(entry)}
              aria-current={selectedReply && replyKey(selectedReply) === replyKey(entry) ? "true" : undefined}>
              <span className="aud-list-subject">@{entry.reply.actor.handle}</span>
              <time dateTime={entry.reply.indexedAt}>{format(entry.reply.indexedAt, shortDate)}</time>
              <span className="aud-list-preview" dir="auto">{entry.reply.text || "Open reply"}</span>
            </button>
          </li>)}
        </ul>}
        {result && !hasListRows && <div className="aud-empty">
          {folder === "needs_reply" && <>
            <h2>{result.uncheckedPosts ? "No replies found so far" : "No replies to answer"}</h2>
            <p>{posts.length ? `Checked ${countLabel(posts.length - result.uncheckedPosts, "recent post", "recent posts")}.` :
              "Replies appear here after you publish from Share Calendar."}</p>
            {posts.length > 0 && <Button variant="secondary" onClick={() => switchFolder("posts")}>See post activity</Button>}
          </>}
          {folder === "posts" && <><h2>No published posts</h2><p>Publish a Bluesky post from Share Calendar to see it here.</p></>}
          {folder === "waiting" && <><h2>No replies waiting</h2><p>Move a reply here when you're waiting to hear back.</p></>}
          {folder === "done" && <><h2>No completed replies</h2><p>Replies you've answered or marked done appear here.</p></>}
        </div>}
      </section>
      {(hasListRows || showingDetail) && <section className="aud-detail" aria-label="Reading pane" tabIndex={-1} ref={detailRef}>
        {showingDetail && <Button className={selectedReply && selectedPost ? "aud-back aud-back-post" : "aud-back"}
          variant="secondary" onClick={back}>
          {selectedReply && selectedPost ? "Back to post" : folder === "posts" ? "Back to posts" : "Back to replies"}
        </Button>}
        {selected && <ReplyDetail key={`${replyKey(selected)}:${selected.reply.cid}`} entry={selected}
          target={{ workspace: result?.workspace ?? activityValue?.workspace ?? workspace, item: selected.post.item, approval: selected.post.approval }}
          busy={saving || inbox.loading || activity.loading} onSaving={setSaving} onSave={updateReply} />}
        {selectedReply && !selected && <p className="aud-placeholder">This reply is no longer in the latest Bluesky results.</p>}
        {folder === "posts" && selectedPost && !selectedReply && <>
          {activity.loading && !activityValue && <p className="aud-placeholder" role="status" data-skeleton="detail">Checking post activity…</p>}
          {activity.error && <p role="alert" className="aud-error">{activity.error}</p>}
          {activityValue && <PostedDetail conversation={activityValue} openReply={openReply} />}
        </>}
        {!showingDetail && <p className="aud-placeholder">Select a {folder === "posts" ? "post" : "reply"} to open it.</p>}
      </section>}
    </div>
    <footer className="aud-footer">
      <a href="https://github.com/loftwah/app-composer/blob/main/docs/agent-connect.md#read-the-bluesky-audience-inbox"
        target="_blank" rel="noreferrer">Connect an agent</a>
    </footer>
  </section>;
}

function AudienceInboxPage() {
  const search = useLocation({ select: (location) => location.searchStr });
  const params = new URLSearchParams(search);
  const workspace = audienceList.safeParse({ workspace: params.get("workspace") ?? undefined });
  const target = audienceRead.safeParse({
    workspace: params.get("workspace") ?? undefined, item: params.get("item"), approval: Number(params.get("approval")),
  });
  if (!workspace.success || (params.has("item") && !target.success))
    return <section className="aud"><h1>Audience inbox</h1><p role="alert">Open this inbox from Share Calendar to check that post.</p></section>;
  return <WorkspaceInbox key={search} workspace={workspace.data.workspace} deepLink={target.success ? target.data : null} />;
}

export const pages: PluginAdminExports["pages"] = withFinder({ "/inbox": AudienceInboxPage });
