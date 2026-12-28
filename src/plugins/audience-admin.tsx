import "../styles/loading.css";
import { withFinder } from "./admin-finder";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "@tanstack/react-router";
import { Button } from "@cloudflare/kumo";
import type { PluginAdminExports } from "emdash";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  emptyTriage, audienceApi, audienceList, audienceRead, audienceReplyStatus,
  type AudienceConversation, type AudienceInbox, type AudienceInboxReply, type AudiencePost,
  type AudienceStatus, type AudienceTarget, type AudienceWork,
} from "../lib/bluesky-audience-contract";
import { bindControlMaterial } from "../browser/control-material.ts";
import { shareItemLink } from "../lib/share-calendar";
import { useNavigationGuard } from "./stacks/use-navigation-guard";
import "./audience-admin.css";

function localDay(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, "0")).join("-");
}
const localTime = new Intl.DateTimeFormat("en-AU", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
const statuses = [
  { id: "needs_reply", label: "To reply" },
  { id: "waiting", label: "Waiting" },
  { id: "done", label: "Done" },
] as const;
const folders = [
  ...statuses,
  { id: "assigned", label: "Assigned to me" },
  { id: "snoozed", label: "Snoozed" },
  { id: "all", label: "All replies" },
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
      (error) => { if (!abort.signal.aborted) { setResult(undefined); setOutcome({ key, error: failure(error) }); } },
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

function format(value: string, short = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = localDay(date).replaceAll("-", "/");
  return short ? day : day + " · " + localTime.format(date);
}

function Stamp({ value }: { value: string }) {
  return <time dateTime={value} title={new Date(value).toISOString()}>{format(value)}</time>;
}

function latest({ reply }: AudienceInboxReply) {
  return reply.responses.at(-1) ?? reply;
}

function belongs({ reply }: AudienceInboxReply, folder: Folder, now: number) {
  const flags = reply.work?.triage;
  if (folder === "all") return true;
  if (folder === "assigned") return flags?.assigned;
  if (flags?.snoozeUntil && Date.parse(flags.snoozeUntil) > now) return folder === "snoozed";
  return audienceReplyStatus(reply) === folder;
}

const postKey = (post: AudiencePost | AudienceTarget) => `${post.item}:${post.approval}`;
const replyKey = ({ post, reply }: AudienceInboxReply) => `${postKey(post)}:${reply.uri}`;

function ReplyDetail({ entry, entries, target, busy, onSaving, onSave, onDirty, jump }: {
  entries: AudienceInboxReply[];
  onDirty: (dirty: boolean) => void;
  jump: (entry: AudienceInboxReply) => void;
  entry: AudienceInboxReply;
  target: AudienceTarget;
  busy: boolean;
  onSaving: (saving: boolean) => void;
  onSave: (work: AudienceWork) => void;
}) {
  const { post, reply } = entry;
  const [savedRevision, setSavedRevision] = useState(reply.work?.revision ?? 0);
  const [threadVersion] = useState(reply.threadVersion);
  const retry = useRef<{ requestId: string; body: string } | null>(null);
  const stale = savedRevision !== (reply.work?.revision ?? 0) || threadVersion !== reply.threadVersion;
  const [triage, setTriage] = useState({ ...(reply.work?.triage ?? emptyTriage), unread: false });
  const [replaceEarlierDraft, setReplace] = useState(false);
  const [changed, setChanged] = useState(false);
  const previous = entries.filter((row) => row.post.accountDid === post.accountDid &&
    row.reply.actor.did === reply.actor.did && replyKey(row) !== replyKey(entry))
    .sort((a, b) => Date.parse(latest(b).indexedAt) - Date.parse(latest(a).indexedAt));
  const [status, setStatus] = useState<AudienceStatus>(audienceReplyStatus(reply));
  const [draft, setDraft] = useState(reply.work?.draft ?? "");
  const [note, setNote] = useState(reply.work?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || stale || (reply.work?.earlierDraft && !replaceEarlierDraft)) return;
    setNotice("");
    setError("");
    setSaving(true);
    onSaving(true);
    try {
      const payload = {
        ...target, replyUri: reply.uri, replyCid: reply.cid, revision: savedRevision,
        triage, threadVersion, replaceEarlierDraft, status, note, draft,
      };
      const body = JSON.stringify(payload);
      if (retry.current?.body !== body) retry.current = { requestId: crypto.randomUUID(), body };
      const work = await call<AudienceWork>("save", JSON.stringify({ ...payload, requestId: retry.current.requestId }));
      retry.current = null;
      setSavedRevision(work.revision);
      setChanged(false);
      onDirty(false);
      setTriage(work.triage);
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
    <p className="aud-muted">Public reply · @{post.account} · Share approval {post.approval}</p>
    <header className="aud-detail-head">
      <div>
        <h2><a href={reply.actor.profileUrl} target="_blank" rel="noreferrer">@{reply.actor.handle}</a></h2>
        <Stamp value={reply.createdAt ?? reply.indexedAt} />
      </div>
      <a className="aud-reply-link" href={reply.permalink} target="_blank" rel="noreferrer">Reply on Bluesky</a>
    </header>
    {reply.partial && <p className="aud-notice" role="status">Some replies may be missing. Check the full thread on Bluesky.</p>}
    <p className="aud-message" dir="auto">{reply.text || "Open on Bluesky to see the reply."}</p>
    <details className="aud-context">
      <summary>Original post and media</summary>
      {post.text && <p className="aud-message" dir="auto">{post.text}</p>}
      <div className="aud-actions">
        <a href={post.permalink} target="_blank" rel="noreferrer">View media on Bluesky</a>
        {target.workspace && <a href={shareItemLink(window.location.origin, target.workspace, post.item)}
          target="_blank" rel="noreferrer">Open Share item</a>}
      </div>
      <p className="aud-muted">Account {post.accountDid} · Published {new Date(post.publishedAt).toISOString()}</p>
      <p className="aud-muted">Reply indexed {new Date(reply.indexedAt).toISOString()} · {reply.actor.did}</p>
    </details>
    {reply.responses.length > 0 && <ul className="aud-follow-ups" aria-label="Follow-ups">
      {reply.responses.map((response) => <li key={response.uri} data-outgoing={response.actor.did === post.accountDid}>
        <a href={response.permalink} target="_blank" rel="noreferrer">@{response.actor.handle}</a>
        {response.actor.did === post.accountDid && <strong> · Your account</strong>}{" "}
        <Stamp value={response.createdAt ?? response.indexedAt} />
        <p className="aud-message" dir="auto">{response.text || "Open the reply on Bluesky to view media."}</p>
      </li>)}
    </ul>}
    {previous.length > 0 && <details className="aud-context">
      <summary>Other conversations with @{reply.actor.handle} ({previous.length})</summary>
      <p className="aud-muted">Same Bluesky identity and publishing account across recent posts.</p>
      {previous.map((row) => <button className="aud-related" type="button" key={replyKey(row)} onClick={() => jump(row)}>
        <Stamp value={latest(row).indexedAt} /> · {row.reply.text || "Open reply"}
      </button>)}
    </details>}
    <form className="aud-form" onSubmit={save} onChange={() => { setChanged(true); onDirty(true); setNotice(""); }}>
      <fieldset disabled={saving}>
        {reply.work?.newIncoming && <p role="status">New activity since your last save. Check the conversation before replying.</p>}
        {reply.work?.sourceChanged && <p>The original reply changed. Check it again before using your note.</p>}
        {reply.work?.earlierDraft && <details open>
          <summary>Earlier draft for the previous version</summary>
          <p className="aud-message" dir="auto">{reply.work.earlierDraft}</p>
          <label className="aud-toggle"><input type="checkbox" checked={replaceEarlierDraft}
            onChange={(e) => setReplace(e.target.checked)} />Replace the earlier draft when I save</label>
        </details>}
        <p className="aud-muted">Public reply to @{reply.actor.handle} from @{post.account}. Check the account, media and length on Bluesky. Saving here is private. Direct messages are unavailable.</p>
        <label>Draft a reply
          <textarea rows={3} maxLength={3000} value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <details open={note ? true : undefined}>
          <summary>Private note</summary>
          <textarea aria-label="Private note" rows={2} maxLength={1000} value={note}
            onChange={(event) => setNote(event.target.value)} />
        </details>
        <div className="aud-checks">
          {([["assigned", "Assign to me"], ["pinned", "Pin"], ["unread", "Keep unread"]] as const).map(([key, label]) =>
            <label key={key} className="aud-toggle"><input type="checkbox" checked={triage[key]}
              onChange={(event) => setTriage({ ...triage, [key]: event.target.checked })} />{label}</label>)}
        </div>
        <div className="aud-pair">
        <label>Tag
          <input type="text" maxLength={64} value={triage.tag} onChange={e => setTriage({ ...triage, tag: e.target.value })} />
        </label>
        <label>Move to
          <select value={status} onChange={(event) => setStatus(event.target.value as AudienceStatus)}>
            {statuses.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        </div>
        <label>Snooze
          <select value={triage.snoozeUntil ?? ""} onChange={(e) => setTriage({ ...triage,
            snoozeUntil: e.target.value ? new Date(Date.now() + Number(e.target.value) * 3600000).toISOString() : null })}>
            <option value="">Off</option>
            {triage.snoozeUntil && <option value={triage.snoozeUntil}>Until {format(triage.snoozeUntil)}</option>}
            {[1, 24, 72].map(hours => <option key={hours} value={hours}>{hours} {hours === 1 ? "hour" : "hours"}</option>)}
          </select>
        </label>
        {triage.snoozeUntil && <p className="aud-muted">{triage.snoozeUntil} · New replies end the snooze.</p>}
        <div className="aud-actions">
          <Button type="submit" variant="primary" disabled={busy || stale || Boolean(reply.work?.earlierDraft && !replaceEarlierDraft)}>
            {saving ? "Saving…" : "Save follow-up"}
          </Button>
          {draft.trim() && <Button type="button" variant="secondary" onClick={copyDraft}>Copy draft</Button>}
        </div>
      </fieldset>
    </form>
    <p className="aud-muted" role="status">{changed ? "Unsaved changes" : reply.work ?
      "Saved privately · " + format(reply.work.savedAt) : "Save to keep this draft and mark the reply as read."}</p>
    {notice && <p role="status" className="aud-notice">{notice}</p>}
    {stale && <p role="alert">This conversation changed. Copy your draft before refreshing.</p>}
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
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");
  const [account, setAccount] = useState("");
  const [since, setSince] = useState("");
  const [now, setNow] = useState(Date.now);
  const [page, setPage] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useNavigationGuard({ changed: dirty, pending: saving, onPending: () => {} });
  function leave() {
    if (saving || (dirty && !window.confirm("Discard unsaved changes to this follow-up?"))) return false;
    setDirty(false);
    return true;
  }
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
  const term = query.trim().toLocaleLowerCase();
  const matches = entries.filter((entry) => {
    const { post, reply } = entry;
    return belongs(entry, folder, now) && (!account || account === post.accountDid) &&
      (!since || localDay(new Date(latest(entry).indexedAt)) >= since) &&
      (!term || [post.account, post.item, post.text, reply.work?.triage.tag,
        ...[reply, ...reply.responses].flatMap(message => [message.actor.handle, message.text])]
        .some(text => text?.toLocaleLowerCase().includes(term)));
  }).sort((a, b) => Number(!!b.reply.work?.triage.pinned) - Number(!!a.reply.work?.triage.pinned) ||
    Date.parse(latest(b).indexedAt) - Date.parse(latest(a).indexedAt));
  const pageSize = 20;
  const start = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1)) * pageSize;
  const shownReplies = matches.slice(start, start + pageSize);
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
    const destination = row ?? pane;
    destination?.focus({ preventScroll: true });
    const top = focus.pane === "detail" && window.matchMedia("(max-width: 47rem)").matches
      ? destination?.closest(".aud") : destination;
    top?.scrollIntoView({ block: row ? "nearest" : "start" });
  }, [folder, selectedPost, selectedReply]);

  function switchFolder(next: Folder) {
    if (!leave()) return;
    setPage(0);
    setFolder(next);
    setSelectedReply(undefined);
    setSelectedPost(null);
  }
  function openPost(post: AudiencePost) {
    if (!leave()) return;
    focusAfterChange.current = { pane: "detail" };
    setSelectedPost({ workspace: result?.workspace ?? workspace, item: post.item, approval: post.approval });
    setSelectedReply(undefined);
  }
  function openReply(entry: AudienceInboxReply) {
    if (selectedReply && replyKey(selectedReply) === replyKey(entry)) return;
    if (!leave()) return;
    focusAfterChange.current = { pane: "detail" };
    if (selectedPost && postKey(selectedPost) !== postKey(entry.post)) {
      setSelectedPost(null);
      setFolder("all");
    }
    setSelectedReply(entry);
  }
  function back() {
    if (!leave()) return;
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
      <Button variant="secondary" disabled={inbox.loading || activity.loading || saving} onClick={() => { if (leave()) { setSelectedReply(undefined); setRefresh((n) => n + 1); } }}>
        {inbox.loading || activity.loading ? "Checking Bluesky…" : "Refresh"}
      </Button>
    </header>
    <div className="aud-folder-frame composer-control-material" ref={materialRef}>
      <nav className="aud-folders" aria-label="Inbox views">
        {folders.map(({ id, label }) => {
          const count = id === "posts" ? undefined : entries.filter((entry) => belongs(entry, id, now)).length;
          return <button key={id} type="button" aria-pressed={id === folder} onClick={() => switchFolder(id)}>
            {label}{count ? <span className="aud-count">{count}</span> : null}
          </button>;
        })}
      </nav>
      <button ref={solidRef} type="button" className="aud-solid" aria-label="Solid controls" aria-pressed={false} hidden>Solid</button>
    </div>
    {inbox.error && <p role="alert" className="aud-error">Couldn't refresh replies. {result ? "Showing the last check." : "Try refreshing."}</p>}
    {result && result.uncheckedPosts > 0 && <p role="status" className="aud-notice">
      Coverage is incomplete. Bluesky didn't return replies for {countLabel(result.uncheckedPosts, "post", "posts")}. Saved work is unchanged. Try refreshing.
    </p>}
    <div className={`aud-body${showingDetail ? " aud-open" : ""}${hasListRows || showingDetail ? " aud-split" : ""}`}>
      <section className="aud-queue" aria-label={visibleFolder} tabIndex={-1} ref={listRef}>
        {!result && inbox.loading && <p className="aud-placeholder" role="status" data-skeleton="rows">Checking for Bluesky replies…</p>}
        {folder !== "posts" && entries.length > 0 && <div className="aud-filters" onChange={() => setPage(0)}>
          <label>Search replies
            <input type="search" placeholder="Message, name, post or tag" value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          <details>
            <summary>{account || since ? "Filters applied" : "Account and date"}</summary>
            <label>Publishing account
              <select value={account} onChange={e => setAccount(e.target.value)}>
                <option value="">All accounts</option>
                {[...new Map(posts.map(p => [p.accountDid, p.account])).entries()].map(([did, name]) =>
                  <option key={did} value={did}>@{name} · {did}</option>)}
              </select>
            </label>
            <label>Active since
              <input type="date" value={since} onChange={e => setSince(e.target.value)} />
            </label>
          </details>
          {(term || account || since) && <Button variant="secondary" onClick={() => {
            setSince(""); setAccount(""); setQuery(""); setPage(0);
          }}>Clear filters</Button>}
        </div>}
        {folder === "posts" && posts.length > 0 && <ul className="aud-list">
          {posts.map((post) => <li key={postKey(post)}>
            <button type="button" className="aud-list-row" data-audience-row={postKey(post)} onClick={() => openPost(post)}
              aria-current={selectedPost && postKey(selectedPost) === postKey(post) ? "true" : undefined}>
              <span className="aud-list-subject" dir="auto">{post.text?.split("\n")[0] || "Published Bluesky post"}</span>
              <time dateTime={post.publishedAt}>{format(post.publishedAt, true)}</time>
              <span className="aud-list-preview">{metrics(post)}</span>
            </button>
          </li>)}
        </ul>}
        {folder !== "posts" && shownReplies.length > 0 && <ul className="aud-list">
          {shownReplies.map((entry) => <li key={replyKey(entry)}>
            <button type="button" className="aud-list-row" data-audience-row={replyKey(entry)} onClick={() => openReply(entry)}
              aria-current={selectedReply && replyKey(selectedReply) === replyKey(entry) ? "true" : undefined}>
              <span className="aud-list-subject">@{entry.reply.actor.handle}</span>
              <time dateTime={latest(entry).indexedAt}>{format(latest(entry).indexedAt, true)}</time>
              <span className="aud-list-preview" dir="auto">{latest(entry).text || "Open reply"}</span>
              <span className="aud-list-preview">To @{entry.post.account} · {entry.post.text || "View post"}</span>
              <span className="aud-flags">
                {entry.reply.partial && <span>Partial thread</span>}
                {entry.reply.work?.triage.pinned && <span>Pinned</span>}
                {(entry.reply.work?.triage.unread ?? !entry.reply.answeredOnBluesky) && <span>Unread</span>}
                {entry.reply.work?.newIncoming && <span>New reply</span>}
                {entry.reply.work?.triage.tag && <span>{entry.reply.work.triage.tag}</span>}
                {entry.reply.work?.triage.snoozeUntil && Date.parse(entry.reply.work.triage.snoozeUntil) > now &&
                  <span>Until {format(entry.reply.work.triage.snoozeUntil)}</span>}
              </span>
            </button>
          </li>)}
        </ul>}
        {folder !== "posts" && matches.length > pageSize && <div className="aud-actions">
          <Button disabled={start === 0} onClick={() => setPage(start / pageSize - 1)}>Previous</Button>
          {start + 1}–{start + shownReplies.length} of {matches.length}
          <Button disabled={start + pageSize >= matches.length} onClick={() => setPage(start / pageSize + 1)}>Next</Button>
        </div>}
        {result && !hasListRows && (folder !== "posts" && (term || account || since) ?
          <p role="status" className="aud-placeholder">No replies match these filters.</p> : <div className="aud-empty">
          {folder === "assigned" && <h2>No replies assigned to you</h2>}
          {folder === "snoozed" && <h2>No snoozed replies</h2>}
          {folder === "all" && <h2>No replies found{result.uncheckedPosts ? " so far" : ""}</h2>}
          {folder === "needs_reply" && <>
            <h2>{result.uncheckedPosts ? "No replies found so far" : "No replies to answer"}</h2>
            <p>{posts.length ? `Checked ${countLabel(posts.length - result.uncheckedPosts, "recent post", "recent posts")}.` :
              "Replies appear here after you publish from Share Calendar."}</p>
            {posts.length > 0 && <Button variant="secondary" onClick={() => switchFolder("posts")}>See post activity</Button>}
          </>}
          {folder === "posts" && <><h2>No published posts</h2><p>Publish a Bluesky post from Share Calendar to see it here.</p></>}
          {folder === "waiting" && <><h2>No replies waiting</h2><p>Move a reply here when you're waiting to hear back.</p></>}
          {folder === "done" && <><h2>No completed replies</h2><p>Replies you've answered or marked done appear here.</p></>}
        </div>)}
      </section>
      {(hasListRows || showingDetail) && <section className="aud-detail" aria-label="Reading pane" tabIndex={-1} ref={detailRef}>
        {showingDetail && <Button className={selectedReply && selectedPost ? "aud-back aud-back-post" : "aud-back"}
          variant="secondary" onClick={back}>
          {selectedReply && selectedPost ? "Back to post" : folder === "posts" ? "Back to posts" : "Back to replies"}
        </Button>}
        {selected && <ReplyDetail key={`${replyKey(selected)}:${selected.reply.cid}`} entry={selected}
          entries={entries} jump={openReply} onDirty={setDirty}
          target={{ workspace: (folder === "posts" ? activityValue?.workspace : result?.workspace) ?? workspace, item: selected.post.item, approval: selected.post.approval }}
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
      {result && <p>Checked {format(result.checkedAt)} · {new Date(result.checkedAt).toISOString()}<br />
        Up to 12 recent Share posts and six levels of visible public replies. Open Bluesky for the full thread.</p>}
      <a href="https://github.com/loftwah/app-composer/blob/main/docs/agent-connect.md#read-the-bluesky-audience-inbox"
        target="_blank" rel="noreferrer">Connect an agent</a>{" · "}
      <a href="/_emdash/admin/plugins/composer-decisions/review?id=audience-reading" target="_blank" rel="noreferrer">Review the inbox layout</a>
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
