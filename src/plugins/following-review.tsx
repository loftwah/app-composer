import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@cloudflare/kumo";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { adminDecisions, decisionResponseUrl } from "../lib/portfolio-decision-contract";
import {
  followingReview, socialChoiceLabels, socialChoices, socialImportBytes,
  type SocialResponse, type SocialReviewResult,
} from "../lib/private-social-review";
import "./following-review.css";

const route = "/_emdash/api/plugins/composer-decisions/following-";
const dateFormat = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeZone: "Australia/Melbourne" });
const formatDate = (date: string) => dateFormat.format(new Date(date));
const number = (value: number) => value.toLocaleString("en-AU");
const postUrl = (id: string) => `https://x.com/i/web/status/${id}`;
const actions = { keep: "Keep following", review: "Discuss this account", defer: "Defer for more evidence" };
const tabs = { review: "Review queue", inventory: "All accounts", posts: "Top posts" } as const;
type Tab = keyof typeof tabs;
type Account = SocialReviewResult["accounts"][number];

async function request<T>(action: string, body: string, signal?: AbortSignal) {
  const response = await apiFetch(route + action, {
    method: "POST", cache: "no-store", signal, headers: { "Content-Type": "application/json" }, body,
  });
  return parseApiResponse<T>(response, "The X review is unavailable. Refresh and try again.");
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function ImportSnapshot({ onSuccess }: { onSuccess: () => void }) {
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    if (file.size > socialImportBytes) {
      setMessage("Choose a snapshot under 8 MB.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await request("import", await file.text());
      setFile(undefined);
      onSuccess();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="fr-import" onSubmit={submit}>
      <label>Archive snapshot <input type="file" accept=".json,application/json" disabled={busy}
        onChange={(event) => setFile(event.target.files?.[0])} /></label>
      <Button type="submit" variant="secondary" disabled={!file || busy}>{busy ? "Importing…" : "Import snapshot"}</Button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}

function AccountReview({ account, etag, onSaved }: {
  account: Account; etag: string; onSaved: (response: SocialResponse) => void;
}) {
  const [choice, setChoice] = useState(account.response?.choice ?? "");
  const [note, setNote] = useState(account.response?.note ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await request<SocialResponse>("save", JSON.stringify({
        account: account.id, etag, revision: account.response?.revision ?? 0,
        ...(choice && { choice }), note,
      }));
      onSaved(response);
      setMessage("Saved in Decisions.");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const handle = account.live?.handle ?? account.handle;
  const title = handle ? `@${handle}` : `Account ${account.id}`;
  const evidence = [
    ["Replies", account.counts.reply], ["Mentions", account.counts.mention], ["Reposts", account.counts.repost], ["Matched likes", account.counts.like],
  ].filter(([, value]) => value).map(([label, value]) => `${number(Number(value))} ${String(label).toLowerCase()}`);
  return (
    <li className="fr-account">
      <div>
        <h2><a href={`https://x.com/i/user/${account.id}`}>{title}</a></h2>
        <p className="fr-meta">{account.mutual ? "Mutual at export" : "One-way at export"}{handle && (account.live?.handle ? " · X identity checked" : " · Archived handle")}
          {account.response?.choice && ` · Saved: ${socialChoiceLabels[account.response.choice]}`}</p>
      </div>
      <p><strong>{actions[account.action]}</strong> · {account.reason}</p>
      {account.clef && <p className="fr-meta">Clef suggests {actions[account.clef.action].toLowerCase()} · {Math.round(account.clef.confidence * 100)}% model score</p>}
      <p>{evidence.length ? evidence.join(" · ") : "No replies, mentions or reposts linked by account ID."}</p>
      <p className="fr-meta">
        {account.last.interaction ? `Last archived interaction ${formatDate(account.last.interaction)}.` : "Last interaction unknown."}
        {" "}
        {account.last.accountPost && account.last.accountPostId
          ? <a href={postUrl(account.last.accountPostId)}>Referenced account post {formatDate(account.last.accountPost)}</a>
          : "The archive has no dated post from this account."}
      </p>
      {account.live ? <p className="fr-meta">
        Checked on X {formatDate(account.live.checkedAt)} · {account.live.status === "post-observed"
          ? <a href={postUrl(account.live.postId)}>Latest public post returned · {formatDate(account.live.postedAt)}</a>
          : account.live.status === "protected" ? "Protected account. Public activity unavailable."
          : account.live.status === "no-post-returned" ? "The API returned no recent public post."
          : "The API could not verify this account."}
      </p> : <p className="fr-meta">Current activity has not been checked.</p>}
      {account.examples.length > 0 && <details>
        <summary>Open source posts</summary>
        <ul>
          {account.examples.map((example) => <li key={example.id}>
            <a href={postUrl(example.id)}>{example.kind} · {formatDate(example.date)}</a>
          </li>)}
        </ul>
      </details>}
      <details className="fr-response">
        <summary>{account.response ? "Review or revise your answer" : "Discuss this account"}</summary>
        <form onSubmit={save}>
          <label>What should happen with this follow?
            <select value={choice} onChange={(event) => setChoice(event.target.value as typeof choice)}>
              <option value="">Leave a note first</option>
              {socialChoices.map((item) => <option value={item} key={item}>{socialChoiceLabels[item]}</option>)}
            </select>
          </label>
          <label>What makes this account worth keeping or revisiting?
            <textarea rows={3} maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="fr-actions">
            <Button type="submit" variant="secondary" disabled={busy || (!choice && !note.trim())}>
              {busy ? "Saving…" : "Save in Decisions"}
            </Button>
            {account.response && <a href={decisionResponseUrl(`x-follow-${account.id}`, account.response.revision)}>Saved answer</a>}
          </div>
          {message && <p role="status">{message}</p>}
        </form>
      </details>
    </li>
  );
}

function PostPatterns({ result }: { result: SocialReviewResult }) {
  if (!result.writing) return null;
  const { all, top } = result.writing;
  const bestCount = result.total;
  const share = (part: number, total: number) => total ? `${(part * 100 / total).toFixed(1)}%` : "—";
  const topics = Object.keys(all.topics).sort((a, b) => (top.topics[b] ?? 0) - (top.topics[a] ?? 0));
  const formats = Object.keys(all.format).sort((a, b) => (top.format[b] ?? 0) - (top.format[a] ?? 0));
  const times = Array.from({ length: 6 }, (_, index) => {
    const hour = index * 4;
    const sum = (values: number[]) => values.slice(hour, hour + 4).reduce((total, value) => total + value, 0);
    return { label: `${String(hour).padStart(2, "0")}:00–${String(hour + 3).padStart(2, "0")}:59`, best: sum(top.hour), all: sum(all.hour) };
  });
  const years = Object.keys(all.year).filter((year) => top.year[year]);
  return (
    <details className="fr-patterns">
      <summary>What shows up in the strongest posts?</summary>
      <p>Compare the top {number(bestCount)} with {number(result.coverage.ranked)} eligible posts. Topics and humour use keyword cues. Times are in Melbourne.</p>
      {result.writing.observations?.map(({ title, body, evidence }) => <section key={title} className="fr-observation">
        <h3>{title}</h3>
        <p>{body}</p>
        {evidence.length > 0 && <ul aria-label="Post evidence">
          {evidence.map((id, index) => <li key={id}><a href={postUrl(id)}>Open example {index + 1}</a></li>)}
        </ul>}
      </section>)}
      <table>
        <thead><tr><th scope="col">Pattern</th><th scope="col">Top posts</th><th scope="col">All ranked</th></tr></thead>
        <tbody>
          {formats.map((label) => <tr key={label}><th scope="row">{label}</th>
            <td>{share(top.format[label] ?? 0, bestCount)}</td><td>{share(all.format[label], result.coverage.ranked)}</td></tr>)}
          {topics.map((label) => <tr key={label}><th scope="row">{label}</th>
            <td>{share(top.topics[label] ?? 0, bestCount)}</td><td>{share(all.topics[label], result.coverage.ranked)}</td></tr>)}
          <tr><th scope="row">Humour cues</th><td>{share(top.humour, bestCount)}</td><td>{share(all.humour, result.coverage.ranked)}</td></tr>
          {years.map((year) => <tr key={year}><th scope="row">{year}</th>
            <td>{share(top.year[year], bestCount)}</td><td>{share(all.year[year], result.coverage.ranked)}</td></tr>)}
          {times.map(({ label, best, all: total }) => <tr key={label}><th scope="row">{label}</th>
            <td>{share(best, bestCount)}</td><td>{share(total, result.coverage.ranked)}</td></tr>)}
        </tbody>
      </table>
    </details>
  );
}

export function FollowingReviewPage() {
  const linkedAccount = new URLSearchParams(location.search).get("account") ?? undefined;
  const [tab, setTab] = useState<Tab>("review");
  const [page, setPage] = useState<number>();
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<SocialReviewResult | null>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const listHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const body = JSON.stringify({ tab, page, filter, query: search, account: linkedAccount });
    void request<{ review: SocialReviewResult | null }>("read", body, controller.signal)
      .then(({ review }) => { if (!controller.signal.aborted) setResult(review); })
      .catch((failure) => { if (!controller.signal.aborted) setError(errorMessage(failure)); });
    return () => controller.abort();
  }, [tab, page, filter, search, linkedAccount, attempt]);

  function loading() {
    setResult(undefined);
    setError("");
  }
  function selectTab(next: Tab) {
    if (next === tab) return;
    loading();
    setTab(next);
    setPage(undefined);
    setFilter("all");
    setSearch("");
    setQuery("");
  }
  function changePage(next: number | undefined) {
    if (next === page) return;
    loading();
    setPage(next);
    listHeading.current?.focus();
  }
  function retry() {
    loading();
    setAttempt((value) => value + 1);
  }

  return (
    <section className="fr-review" aria-labelledby="fr-title">
      <header>
        <a href={adminDecisions}>Decisions</a>
        <h1 id="fr-title">X following review</h1>
        <p>See who you follow, what the archive remembers, and which accounts you want to keep in your feed.</p>
      </header>
      {linkedAccount ? <p><a href={followingReview}>Return to the review queue</a></p> :
        <nav className="fr-tabs" aria-label="X review views">
          {(Object.keys(tabs) as Tab[]).map((item) => <button type="button" aria-pressed={item === tab} key={item}
            onClick={() => selectTab(item)}>{tabs[item]}</button>)}
        </nav>}
      {error && <div role="alert"><p>{error}</p><Button type="button" variant="secondary" onClick={retry}>Retry</Button></div>}
      {tab === "inventory" && !linkedAccount && <form className="fr-search" onSubmit={(event) => {
        event.preventDefault();
        if (query.trim() === search && page === 0) return;
        loading();
        setSearch(query.trim());
        setPage(0);
      }}>
        <label>Handle or account ID<input value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} /></label>
        <label>Relationship<select value={filter} onChange={(event) => {
          loading();
          setFilter(event.target.value);
          setPage(0);
        }}>
          <option value="all">All accounts</option><option value="mutual">Mutual at export</option>
          <option value="one-way">One-way at export</option><option value="unreviewed">Awaiting a choice</option>
          <option value="protected">Protected</option>
        </select></label>
        <Button type="submit" variant="secondary">Find accounts</Button>
      </form>}
      <h2 className="fr-results-heading" ref={listHeading} tabIndex={-1}>{linkedAccount ? "Account evidence" : tabs[tab]}</h2>
      {result === undefined && !error && <p role="status">Opening the private snapshot…</p>}
      {result === null && <><p>Import the review snapshot from your existing X archive to begin.</p><ImportSnapshot onSuccess={retry} /></>}
      {result && (
        <>
          <p className="fr-meta">
            Archive from {formatDate(result.generated)} · {number(result.coverage.following)} followed · {number(result.coverage.mutual)} mutual · {number(result.coverage.following - result.coverage.mutual)} one-way
            {result.partial && " · Partial export"}
          </p>
          {tab === "posts" ? (
            <>
              <p>Original posts ranked by recorded likes plus reposts. Replies and reposts are excluded. The export has no impressions, bookmarks or reply counts for this ranking.</p>
              <PostPatterns result={result} />
              <ol className="fr-list" start={result.page * result.size + 1}>
                {result.posts.map((post) => <li className="fr-post" key={post.id}>
                  <p>{post.text}</p>
                  <p className="fr-meta">{number(post.likes)} likes · {number(post.reposts)} reposts · {post.format} · {formatDate(post.date)}</p>
                  <details><summary>Source</summary><p>
                    <a href={postUrl(post.id)}>Open post on X</a> · {post.member}, record {post.ordinal + 1}
                  </p></details>
                </li>)}
              </ol>
            </>
          ) : (
            <>
              {tab === "review" && !linkedAccount && <p>{number(result.answered)} of {number(result.coverage.following)} decisions saved. Any change to your following list happens individually on X.</p>}
              <p className="fr-meta">{number(result.coverage.direct)} accounts have dated interactions linked by ID. Archive dates describe historical evidence. Any X checks include the date they ran.</p>
              {result.accounts.length === 0 && <p>No accounts match these filters.</p>}
              <ol className="fr-list" start={result.page * result.size + 1}>
                {result.accounts.map((account) => <AccountReview key={account.id} account={account} etag={result.etag}
                  onSaved={(response) => setResult((latest) => latest?.etag !== result.etag ? latest : {
                    ...latest,
                    answered: latest.answered + Number(Boolean(response.choice)) - Number(Boolean(account.response?.choice)),
                    accounts: latest.accounts.map((row) => row.id === account.id ? { ...row, response } : row),
                  })} />)}
              </ol>
            </>
          )}
          {!linkedAccount && result.total > 0 && <nav className="fr-actions fr-pages" aria-label="Result pages">
            <Button type="button" variant="secondary" disabled={result.page === 0}
              onClick={() => changePage(result.page - 1)}>Previous</Button>
            <span>{number(result.page * result.size + 1)}–{number(Math.min((result.page + 1) * result.size, result.total))} of {number(result.total)}</span>
            <Button type="button" variant="secondary" disabled={(result.page + 1) * result.size >= result.total}
              onClick={() => changePage(result.page + 1)}>Next</Button>
            {tab === "review" && page !== undefined && <Button type="button" variant="secondary"
              onClick={() => changePage(undefined)}>Resume saved review</Button>}
          </nav>}
          {!linkedAccount && <details className="fr-source">
            <summary>Archive coverage and refresh</summary>
            <p>{number(result.coverage.likes)} archived likes. {number(result.coverage.handleBearingLikeLinks)} links included a handle. {number(result.coverage.joinedLikes ?? 0)} likes matched to an account through an archived reply target.</p>
            <p>Source SHA-256 <code>{result.sourceSha}</code></p>
            <ImportSnapshot onSuccess={retry} />
          </details>}
        </>
      )}
    </section>
  );
}
