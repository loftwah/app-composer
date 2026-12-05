import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "@tanstack/react-router";
import { Button } from "@cloudflare/kumo";
import type { PluginAdminExports } from "emdash";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  audienceApi, audienceLimit, audienceList, audienceRead, audienceScope,
  type AudienceConversation, type AudienceList, type AudiencePost, type AudienceReply,
  type AudienceStatus, type AudienceTarget, type AudienceWork,
} from "../lib/bluesky-audience-contract";
import "./audience-admin.css";

const melbourne = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Melbourne",
});

async function call<T>(action: string, input: object, signal?: AbortSignal) {
  const response = await apiFetch(`${audienceApi}/${action}`, {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input), signal,
  });
  return parseApiResponse<T>(response, "Audience inbox is unavailable. Try again.");
}

function failure(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function countLabel(count: number | null, singular: string, plural: string) {
  return `${count ?? "–"} ${count === 1 ? singular : plural}`;
}

function metrics(post: AudiencePost) {
  if (!post.counts) return "Public counts unavailable";
  const { replies, likes, reposts, quotes } = post.counts;
  return [
    countLabel(replies, "reply", "replies"),
    countLabel(likes, "like", "likes"),
    countLabel(reposts, "repost", "reposts"),
    countLabel(quotes, "quote", "quotes"),
  ].join(" · ");
}

function needsReply(reply: AudienceReply) {
  return !reply.answeredOnBluesky && (reply.work === null || reply.work.status === "needs_reply");
}

function Reply({ reply, target, onSave }: {
  reply: AudienceReply; target: AudienceTarget; onSave: (work: AudienceWork) => void;
}) {
  const stored = reply.work;
  const [status, setStatus] = useState<AudienceStatus>(reply.work?.status ?? (reply.answeredOnBluesky ? "done" : "needs_reply"));
  const [draft, setDraft] = useState(reply.work?.draft ?? "");
  const [note, setNote] = useState(reply.work?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const state = { ...reply, work: stored };

  async function save(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setError("");
    setSaving(true);
    try {
      onSave(await call<AudienceWork>("save", {
        ...target, replyUri: reply.uri, replyCid: reply.cid, revision: stored?.revision ?? 0,
        requestId: crypto.randomUUID(), status, note, draft,
      }));
      setNotice("Follow-up saved.");
    } catch (err) {
      setError(failure(err));
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    setNotice("");
    setError("");
    try {
      await navigator.clipboard.writeText(draft);
      setNotice("Reply draft copied.");
    } catch {
      setError("Couldn't use the clipboard. Select and copy the reply draft.");
    }
  }

  return <article className="aud-reply">
    <div className="aud-row">
      <a href={reply.actor.profileUrl} target="_blank" rel="noreferrer">@{reply.actor.handle}</a>
      <span className={needsReply(state) ? "aud-attention" : "aud-muted"}>
        {reply.answeredOnBluesky ? "Replied on Bluesky" : (stored?.status === "done" ? "Done" : stored?.status === "waiting" ? "Waiting" : "Review")}
      </span>
    </div>
    <time className="aud-muted" dateTime={reply.indexedAt}>{melbourne.format(new Date(reply.indexedAt))}</time>
    <p className="aud-message" dir="auto">{reply.text || "This reply has no text. Open it on Bluesky."}</p>
    {reply.responses.length > 0 && <details>
      <summary>{reply.responses.length} visible follow-up{reply.responses.length === 1 ? "" : "s"}</summary>
      <ul className="aud-follow-ups">
        {reply.responses.map((response) => <li key={response.uri}>
          <a href={response.permalink} target="_blank" rel="noreferrer">@{response.actor.handle}</a>
          <p dir="auto">{response.text || "Open on Bluesky to see this follow-up."}</p>
        </li>)}
      </ul>
    </details>}
    <div className="aud-actions">
      <a href={reply.permalink} target="_blank" rel="noreferrer">Reply on Bluesky</a>
    </div>
    <details className="aud-work">
      <summary>{stored?.draft ? "Edit draft and follow-up" : "Draft a reply or record a follow-up"}</summary>
      {stored?.sourceChanged && <p>This reply changed. Check the latest text before reusing your note.</p>}
      <form onSubmit={save}>
        <fieldset disabled={saving}>
          <label>Follow-up
            <select value={status} onChange={(event) => setStatus(event.target.value as AudienceStatus)}>
              <option value="needs_reply">Needs a look</option>
              <option value="waiting">Waiting</option>
              <option value="done">Done</option>
            </select>
          </label>
          <label>Private note
            <textarea rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <label>Reply draft
            <textarea rows={3} maxLength={3000} value={draft} onChange={(event) => setDraft(event.target.value)} />
          </label>
          <div className="aud-actions">
            <Button type="submit" variant="primary">{saving ? "Saving…" : "Save follow-up"}</Button>
            {draft.trim() && <Button type="button" variant="secondary" onClick={copy}>Copy reply draft</Button>}
          </div>
        </fieldset>
      </form>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="aud-error">{error}</p>}
    </details>
  </article>;
}

type Load<T> = { key: string; value: T } | { key: string; error: string };
const samePost = (left: AudienceTarget | null, right: AudienceTarget) =>
  left?.item === right.item && left.approval === right.approval && left.workspace === right.workspace;

function AudienceInbox() {
  const search = useLocation({ select: (location) => location.searchStr });
  const params = new URLSearchParams(search);
  const workspaceParam = params.get("workspace") ?? undefined;
  const workspace = audienceList.safeParse({ workspace: workspaceParam });
  const deepLink = audienceRead.safeParse({
    workspace: workspaceParam, item: params.get("item"), approval: Number(params.get("approval")),
  });
  const [choice, setChoice] = useState<{ search: string; target: AudienceTarget }>();
  const [refresh, setRefresh] = useState(0);
  const [list, setList] = useState<Load<AudienceList>>();
  const [detail, setDetail] = useState<Load<AudienceConversation>>();
  const listKey = `${search}:${refresh}`;
  const loaded = list?.key === listKey ? list : undefined;
  const value = loaded && "value" in loaded ? loaded.value : undefined;
  const posts = [...(value?.posts ?? [])].sort((a, b) => (b.counts?.replies ?? -1) - (a.counts?.replies ?? -1));
  const defaultPost = posts[0];
  const selected = choice?.search === search ? choice.target : deepLink.success ? deepLink.data :
    defaultPost && value?.workspace ? { workspace: value.workspace, item: defaultPost.item, approval: defaultPost.approval } : null;
  const detailTarget = selected ? JSON.stringify(selected) : "";
  const detailKey = detailTarget ? `${detailTarget}:${refresh}` : "";
  const active = detail?.key === detailKey ? detail : undefined;
  const conversation = active && "value" in active ? active.value : undefined;
  const shown = conversation;
  const invalidLink = !workspace.success || (params.has("item") && !deepLink.success);

  useEffect(() => {
    if (invalidLink) return;
    const abort = new AbortController();
    void call<AudienceList>("list", { workspace: workspaceParam }, abort.signal).then(
      (result) => { if (!abort.signal.aborted) setList({ key: listKey, value: result }); },
      (error) => { if (!abort.signal.aborted) setList({ key: listKey, error: failure(error) }); },
    );
    return () => abort.abort();
  }, [invalidLink, listKey, workspaceParam]);

  useEffect(() => {
    if (invalidLink || !detailTarget) return;
    const abort = new AbortController();
    void call<AudienceConversation>("read", JSON.parse(detailTarget), abort.signal).then(
      (result) => { if (!abort.signal.aborted) setDetail({ key: detailKey, value: result }); },
      (error) => { if (!abort.signal.aborted) setDetail({ key: detailKey, error: failure(error) }); },
    );
    return () => abort.abort();
  }, [detailKey, detailTarget, invalidLink]);

  const replies = shown?.replies ? [...shown.replies].sort((a, b) => Number(needsReply(b)) - Number(needsReply(a))) : undefined;
  return <section className="aud">
    <header className="aud-head">
      <div>
        <h1>Audience inbox</h1>
        <p>See who engaged with posts published from Maestro and pick up conversations on Bluesky.</p>
      </div>
      <Button variant="secondary" onClick={() => {
        if (selected) setChoice({ search, target: selected });
        setRefresh((count) => count + 1);
      }}>Refresh Bluesky</Button>
    </header>
    {invalidLink ? <p role="alert">This inbox link is invalid. Open the inbox from Share Calendar.</p> : <>
      {loaded && "error" in loaded && <p role="alert" className="aud-error">{loaded.error}</p>}
      <div className="aud-grid">
        <nav aria-label="Published Bluesky posts">
          <h2>Published posts</h2>
          <p className="aud-muted">Latest {audienceLimit} · posts with replies first</p>
          {!loaded && <p role="status">Checking Bluesky…</p>}
          {value?.posts.length === 0 && <p>No Bluesky deliveries for this workspace yet.</p>}
          <ul className="aud-posts">
            {posts.map((post) => {
              const target = { workspace: value?.workspace ?? undefined, item: post.item, approval: post.approval };
              return <li key={`${post.item}:${post.approval}`}>
                <button type="button" aria-current={samePost(selected, target) ? "true" : undefined}
                  onClick={() => setChoice({ search, target })}>
                  <span className="aud-preview" dir="auto">{post.text ?? "Open published receipt"}</span>
                  <small>@{post.account} · {melbourne.format(new Date(post.publishedAt))}</small>
                  <small>{metrics(post)}</small>
                </button>
              </li>;
            })}
          </ul>
        </nav>
        <section aria-label="Selected conversation" className="aud-conversation" aria-busy={Boolean(selected && !active)}>
          {selected && !active && <p role="status">Checking this conversation…</p>}
          {active && "error" in active && <p role="alert" className="aud-error">{active.error}</p>}
          {selected && shown && <>
            <div className="aud-root">
              <div className="aud-row">
                <h2>Conversation</h2>
                <a href={shown.post.permalink} target="_blank" rel="noreferrer">View original post</a>
              </div>
              <p className="aud-message" dir="auto">{shown.post.text ?? "The original post is unavailable in Bluesky's public view."}</p>
              <p className="aud-muted">{metrics(shown.post)} · Checked {melbourne.format(new Date(shown.checkedAt))} Melbourne time</p>
            </div>
            <section className="aud-replies" aria-label="Public replies">
              <h3>Public replies</h3>
              {replies && replies.length > 0 && <p className="aud-muted">{replies.filter(needsReply).length} to review in this view</p>}
              {replies && replies.length === 0 && <p>No direct public replies visible.</p>}
              {!replies && <p>Replies are unavailable. Refresh to try again.</p>}
              {replies?.map((reply) => <Reply key={`${reply.uri}:${reply.cid}`} reply={reply} target={selected}
                onSave={(work) => setDetail((current) => {
                  if (!current || !("value" in current) || current.key !== detailKey) return current;
                  return { ...current, value: { ...current.value, replies: current.value.replies?.map((entry) =>
                    entry.uri === reply.uri ? { ...entry, work } : entry) ?? null } };
                })} />)}
            </section>
            <details className="aud-likes">
              <summary>Who liked this post {shown.likes ? `(${shown.likes.people.length}${shown.likes.hasMore ? "+" : ""})` : ""}</summary>
              {shown.likes === null ? <p>Likes are unavailable.</p> : shown.likes.people.length === 0 ?
                <p>No public likes visible.</p> : <>
                  <ul>{shown.likes.people.map((person) => <li key={person.did}>
                    <a href={person.profileUrl} target="_blank" rel="noreferrer">@{person.handle}</a>
                  </li>)}</ul>
                  {shown.likes.hasMore && <p>Showing up to 40 recent public likes.</p>}
                </>}
            </details>
          </>}
        </section>
      </div>
    </>}
    <details className="aud-agent">
      <summary>Read with MCP</summary>
      <p>With an audience read token scoped to <code>{audienceScope}</code>, an agent can find questions worth answering and suggest replies with links to the originals.</p>
      <a href="https://github.com/loftwah/app-composer/blob/main/docs/agent-connect.md#read-the-bluesky-audience-inbox"
        target="_blank" rel="noreferrer">Connect an agent</a>
    </details>
  </section>;
}

export const pages: PluginAdminExports["pages"] = { "/inbox": AudienceInbox };
