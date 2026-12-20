import "../styles/loading.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@cloudflare/kumo";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { adminDecisions, decisionResponseUrl } from "../lib/portfolio-decision-contract";
import {
  activityFreshDays, documentedImportance, followingReview, quietPostingDays, reviewCohortCopy, reviewCohorts, socialChoiceLabels, strongImportance, socialChoices, socialImportBytes,
  type ReviewCohort, type SocialResponse, type SocialReviewResult,
} from "../lib/private-social-review";
import { FollowingReviewStats } from "./following-review-stats.tsx";
import "./following-review.css";

const route = "/_emdash/api/plugins/composer-decisions/following-";
const dateFormat = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeZone: "Australia/Melbourne" });
const formatDate = (date: string) => dateFormat.format(new Date(date));
const number = (value: number) => value.toLocaleString("en-AU");
const postUrl = (id: string) => `https://x.com/i/web/status/${id}`;
const tabs = { removal: "Removal review", review: "Groups", activity: "Posting activity", inventory: "All accounts", posts: "Top posts" } as const;
type Tab = keyof typeof tabs;
type Account = SocialReviewResult["accounts"][number];

const relationshipAtExport = (mutual: boolean) => mutual
  ? "You followed each other at export."
  : "At export, you followed them and they didn’t follow you back.";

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

function AccountReview({ account, etag, expanded, onSaved, onTag, removal }: {
  account: Account; etag: string; expanded: boolean; removal?: boolean;
  onSaved: (response: SocialResponse) => void; onTag?: (tag: string) => void;
}) {
  const suggested = account.clef?.action === "keep" || account.clef?.action === "defer" ? account.clef.action : "";
  const [choice, setChoice] = useState(account.response?.choice ?? (account.groupFlagged ? "remove" : account.response ? "" : suggested));
  const [note, setNote] = useState(account.response?.note ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(nextChoice: typeof choice) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await request<SocialResponse>("save", JSON.stringify({
        account: account.id, etag, revision: account.response?.revision ?? 0,
        ...(nextChoice && { choice: nextChoice }), note,
      }));
      onSaved(response);
      setMessage("Saved.");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const handle = account.live?.handle ?? account.handle;
  const title = account.profile?.name || (handle ? `@${handle}` : `Account ${account.id}`);
  const profileUrl = `https://x.com/i/user/${account.id}`;
  const examples = account.examples.slice(0, 2);
  const stats = [
    ["Replies", account.counts.reply], ["Mentions", account.counts.mention], ["Reposts", account.counts.repost], ["Matched likes", account.counts.like],
  ] as const;
  const importance = documentedImportance(account);
  const activity = {
    quiet: "Long gap in public posts", recent: "Public post observed", stale: "Check needs a refresh",
    unavailable: "No public post available", unchecked: "Activity unchecked", protected: "Protected profile",
  }[account.posting];
  return (
    <li className="fr-account">
      <details className="fr-account-details" open={expanded || undefined}>
        <summary className="fr-account-summary">
          {account.profile?.avatar && <img alt="" className="fr-avatar" width="32" height="32" loading="lazy"
            referrerPolicy="no-referrer" src={account.profile.avatar} onError={(event) => { event.currentTarget.hidden = true; }} />}
          <span className="fr-account-identity">
            <span className="fr-account-name">{title}</span>
            {account.profile?.name && handle && <span className="fr-meta">@{handle}</span>}
            <span className="fr-account-context">
              <span>{account.mutual ? "You followed each other" : "Didn’t follow you back"}</span>
              <span>{activity}</span>
              {account.groupFlagged && <span className="fr-card-status">Flagged by group</span>}
              {account.response?.choice && <span className="fr-card-status">
                {account.response.choice === "protect" ? "Important · protected by you" : socialChoiceLabels[account.response.choice]}
              </span>}
              {!account.response?.choice && importance.score >= strongImportance && <span className="fr-card-status">Likely important · Clef</span>}
            </span>
          </span>
        </summary>
        <div className="fr-account-evidence">

          <dl className="fr-card-stats" aria-label="Archived interactions from you">
            {stats.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{number(count ?? 0)}</dd></div>)}
          </dl>
          <div className="fr-importance">
            <span title="Clef scores how much the archive supports importance to you">Clef importance evidence</span>
            <strong>{importance.signal === "none" && !account.mutual ? "Unknown" : `${importance.score.toFixed(1)} / 4`}</strong>
            {(importance.signal !== "none" || account.mutual) &&
              <meter aria-label="Strength of archived importance evidence" min={0} max={4} value={importance.score} />}
          </div>
          {account.profile?.bio && <p className="fr-bio">{account.profile.bio}</p>}
          {account.profile && account.profile.tags.length > 0 && <ul className="fr-tags" aria-label="Topics suggested by the public bio">
            {account.profile.tags.map((tag) => <li key={tag}>{onTag
              ? <button type="button" onClick={() => onTag(tag)}>{tag}</button>
              : tag}</li>)}
          </ul>}
          {account.live?.status === "post-observed" &&
            <p className="fr-meta"><a href={postUrl(account.live.postId)}>Latest public post returned · {formatDate(account.live.postedAt)}</a></p>}
          {examples.length > 0 && <ul className="fr-interactions" aria-label="Recent interactions in your archive">
            {examples.map((example) => <li key={example.id}>
              <a href={postUrl(example.id)} target="_blank" rel="noreferrer">{example.kind} · {formatDate(example.date)}</a>
              {example.excerpt && <p>{example.excerpt}</p>}
            </li>)}
          </ul>}
          <div className="fr-actions fr-removal-actions">
            <a href={profileUrl} target="_blank" rel="noreferrer">{removal ? "Check account on X" : "Open profile on X"}</a>
            {removal && !account.groupFlagged && account.response?.choice !== "remove" &&
              <Button type="button" variant="secondary" disabled={busy} onClick={() => void save("remove")}>Flag to go</Button>}
            {removal && <Button type="button" variant="secondary" disabled={busy} onClick={() => void save("keep")}>Keep</Button>}
            {account.response?.choice !== "protect" && <Button type="button" variant="secondary" disabled={busy}
              onClick={() => void save("protect")}>Mark important</Button>}
          </div>
          {message && <p role="status">{message}</p>}
          <details>
            <summary>Source evidence</summary>
            <p>{relationshipAtExport(account.mutual)}</p>
            <p className="fr-meta">Clef uses follow-back, replies, mentions, reposts, matched likes and their archive recency. It estimates the strength of those signals. Feed value and personal ties may still be unknown.</p>
            <p className="fr-meta">
              {account.live ? `Checked on X ${formatDate(account.live.checkedAt)}.` : "Current activity has not been checked."}
              {" "}
              {account.last.interaction && `Last archived interaction ${formatDate(account.last.interaction)}.`}
            </p>
            {account.profile?.followers !== undefined && <p>{number(account.profile.followers)} followers at the profile check.</p>}
            {account.last.accountPost && account.last.accountPostId &&
              <p><a href={postUrl(account.last.accountPostId)}>Referenced account post {formatDate(account.last.accountPost)}</a></p>}
            {account.examples.length > 0 && <ul>
              {account.examples.map((example) => <li key={example.id}>
                <a href={postUrl(example.id)}>{example.kind} · {formatDate(example.date)}</a>
                {example.member && example.ordinal !== undefined && ` · ${example.member}, record ${example.ordinal + 1}`}
              </li>)}
            </ul>}
          </details>
          <details className="fr-response">
            <summary>{account.response || account.groupFlagged ? "Change choice or add a note" : "Add a note or choice"}</summary>
            <form onSubmit={(event) => { event.preventDefault(); void save(choice); }}>
              <label>Where should this account go?
                <select value={choice} onChange={(event) => setChoice(event.target.value as typeof choice)}>
                  <option value="">Leave a note first</option>
                  {socialChoices.map((item) => <option value={item} key={item}>{socialChoiceLabels[item]}</option>)}
                </select>
              </label>
              {!account.response && !account.groupFlagged && suggested && <p className="fr-meta">
                Clef suggested {socialChoiceLabels[suggested].toLowerCase()} from archive evidence.
              </p>}
              <label>What would you like to remember?
                <textarea rows={3} maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} />
              </label>
              <div className="fr-actions">
                <Button type="submit" variant="secondary" disabled={busy || (!choice && !note.trim())}>
                  {busy ? "Saving…" : "Save choice"}
                </Button>
                {account.response && <a href={decisionResponseUrl(`x-follow-${account.id}`, account.response.revision)}>Saved answer</a>}
              </div>
            </form>
          </details>
        </div>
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

function GroupQuestions({ result, cohort }: { result: SocialReviewResult; cohort: ReviewCohort }) {
  const [copyStatus, setCopyStatus] = useState("");
  async function copy() {
    const accounts = result.accounts.map(({ id, handle, live, profile, counts, mutual, response, groupFlagged }) => ({
      url: `https://x.com/i/user/${id}`, handle: live?.handle ?? handle, tags: profile?.tags,
      relationshipAtExport: relationshipAtExport(mutual), linkedInteractionsFromMe: counts, savedChoice: response?.choice ?? (groupFlagged ? "remove (group flag)" : undefined),
      publicPostReturned: live?.status === "post-observed" ? { id: live.postId, date: live.postedAt } : undefined,
    }));
    try {
      await navigator.clipboard.writeText(
        `Help me review this small group of X follows. Explain the evidence for each account and what is still unknown. Ask at most one question that would change the recommendation. Skip anyone marked keep or protect. Make no changes to X.\n\n` +
        JSON.stringify({ group: reviewCohortCopy[cohort].title, archiveDate: result.generated, accounts }, null, 2),
      );
      setCopyStatus("Copied the visible group. Paste it into our chat.");
    } catch {
      setCopyStatus("Copy failed. You can bring an account link to our chat.");
    }
  }
  return <details className="fr-questions">
    <summary>Ask about this group</summary>
    <h3>Why are these accounts here?</h3>
    <p>{reviewCohortCopy[cohort].detail}</p>
    <h3>How much do we know?</h3>
    <p>{number(result.profiles)} of {number(result.coverage.following)} profiles have a current lookup. Relationship and interaction evidence comes from the export. Profile tags come from words in public bios.</p>
    <h3>What have I saved?</h3>
    <p>{number(result.outcomes.keep)} kept · {number(result.outcomes.protect)} protected · {number(result.outcomes.remove + result.groupFlags.count)} to consider removing · {number(result.outcomes.defer)} deferred.</p>
    <Button type="button" variant="secondary" onClick={() => void copy()} disabled={!result.accounts.length}>Copy visible group for Codex</Button>
    <p className="fr-meta">Copy a brief to discuss here, or <a href="/_emdash/admin/plugins/composer-stacks/enquiries#owner-feedback">continue in Inbox</a>. The brief includes public profile links and archive signals. Your notes stay in Composer.</p>
    {copyStatus && <p role="status">{copyStatus}</p>}
  </details>;
}

export function FollowingReviewPage() {
  const params = new URLSearchParams(location.search);
  const linkedAccount = params.get("account") ?? undefined;
  const [tab, setTab] = useState<Tab>(() => {
    if (linkedAccount || params.get("view") === "flagged" || params.get("view") === "groups") return "review";
    if (params.get("view") === "activity") return "activity";
    if (params.get("view") === "important") return "inventory";
    return "removal";
  });
  const [removalMode, setRemovalMode] = useState<"one-way" | "quiet">(() => params.get("basis") === "quiet" ? "quiet" : "one-way");
  const [page, setPage] = useState<number>();
  const [filter, setFilter] = useState(() => params.get("view") === "important" ? "important" : "all");
  const [cohort, setCohort] = useState<ReviewCohort>(() => params.get("view") === "flagged" ? "set-aside" : "both");
  const [activity, setActivity] = useState<"quiet" | "recheck">("quiet");
  const [sort, setSort] = useState<"default" | "importance">(() => params.get("view") === "important" ? "importance" : "default");
  const [groupBusy, setGroupBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<SocialReviewResult | null>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const listHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const body = JSON.stringify({
      tab: tab === "activity" || tab === "removal" ? "inventory" : tab, page,
      filter: tab === "removal" && removalMode === "one-way" ? "removal" : filter,
      query: search, account: linkedAccount, cohort, sort,
      activity: tab === "activity" ? activity : tab === "removal" && removalMode === "quiet" ? "quiet" : "all",
    });
    void request<{ review: SocialReviewResult | null }>("read", body, controller.signal)
      .then(({ review }) => { if (!controller.signal.aborted) setResult(review); })
      .catch((failure) => { if (!controller.signal.aborted) setError(errorMessage(failure)); });
    return () => controller.abort();
  }, [tab, page, filter, search, linkedAccount, cohort, activity, removalMode, sort, attempt]);

  function loading() {
    setResult(undefined);
    setError("");
    setSavedNotice("");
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
  function changeCohort(next: ReviewCohort) {
    if (next === cohort) return;
    setCohort(next);
    setError("");
    setPage(undefined);
    setSearch("");
    setQuery("");
    setSavedNotice("");
    listHeading.current?.focus();
  }
  function searchFor(term: string) {
    setQuery(term);
    if (term === search && (page ?? 0) === 0) return;
    loading();
    setSearch(term);
    setPage(0);
  }
  function retry() {
    loading();
    setAttempt((value) => value + 1);
  }

  async function saveGroup(action: "flag" | "undo") {
    if (!result || groupBusy) return;
    setGroupBusy(true);
    setError("");
    setSavedNotice("");
    try {
      const saved = await request<{ count: number }>("group", JSON.stringify({
        action, revision: result.groupFlags.revision,
        ...(action === "flag" && { etag: result.etag, total: result.cohorts.both }),
      }));
      if (action === "flag") selectTab("activity");
      else setPage(undefined);
      setSavedNotice(action === "flag"
        ? `${number(saved.count)} accounts flagged for removal review in Composer.`
        : "Group flag undone. Individual choices are still saved.");
      setAttempt((value) => value + 1);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setGroupBusy(false);
    }
  }

  const groupLoaded = tab !== "review" || Boolean(linkedAccount) || result?.cohort === cohort;
  const pageRange = result && result.total > 0
    ? `${number(result.page * result.size + 1)}–${number(Math.min((result.page + 1) * result.size, result.total))} of ${number(result.total)}`
    : "";
  return (
    <section className="fr-review" aria-labelledby="fr-title">
      <header>
        <a href={adminDecisions}>Decisions</a>
        <h1 id="fr-title">X following review</h1>
      </header>
      {linkedAccount ? <p><a href={followingReview}>Return to the review queue</a></p> :
        <nav className="fr-tabs" aria-label="X review views">
          {(Object.keys(tabs) as Tab[]).map((item) => <button type="button" aria-pressed={item === tab} key={item}
            onClick={() => selectTab(item)}>{tabs[item]}</button>)}
        </nav>}
      {error && <div role="alert"><p>{error}</p><Button type="button" variant="secondary" onClick={retry}>Retry</Button></div>}
      {result && tab === "review" && !linkedAccount && <>
        <nav className="fr-cohorts" aria-label="Account groups">
          {reviewCohorts.map((key) => <button key={key} type="button" aria-pressed={cohort === key}
            onClick={() => changeCohort(key)}>
            <span>{reviewCohortCopy[key].title}</span>
            <strong>{number(result.cohorts[key])}</strong>
          </button>)}
        </nav>
        <label className="fr-cohort-select">Account group
          <select value={cohort} onChange={(event) => changeCohort(event.target.value as ReviewCohort)}>
            {reviewCohorts.map((key) => <option key={key} value={key}>
              {reviewCohortCopy[key].title} ({number(result.cohorts[key])})
            </option>)}
          </select>
        </label>
      </>}
      {savedNotice && <p role="status" className="fr-feedback">{savedNotice}</p>}
      {!linkedAccount && result && tab !== "posts" && <FollowingReviewStats result={result} />}
      {tab === "removal" && <div className="fr-activity-controls">
        <p>Check faces and exchanges here, then open the account on X to verify the relationship and unfollow manually. Keeps and protected accounts stay out of this list.</p>
        <div className="fr-actions">
          <Button type="button" variant="secondary" aria-pressed={removalMode === "one-way"} onClick={() => {
            if (removalMode === "one-way") return;
            setPage(undefined); setRemovalMode("one-way"); setSavedNotice("");
          }}>Didn’t follow back at export{result && ` · ${number(result.removalCandidates)}`}</Button>
          <Button type="button" variant="secondary" aria-pressed={removalMode === "quiet"} onClick={() => {
            if (removalMode === "quiet") return;
            setPage(undefined); setRemovalMode("quiet"); setSavedNotice("");
          }}>Quiet posting{result && ` · ${number(result.activity.quietCandidates)}`}</Button>
        </div>
        <p><a href={`${followingReview}?view=important`}>See important accounts</a></p>
        {removalMode === "quiet" && <p className="fr-meta">The last public post was at least {quietPostingDays} days old at a check within the past {activityFreshDays} days.</p>}
      </div>}
      {tab === "activity" && result && <div className="fr-activity-controls">
        <p>Look for accounts whose latest public post was already {quietPostingDays} days old when checked. Checks expire after {activityFreshDays} days. This measures visible posting activity.</p>
        <div className="fr-actions">
          <Button type="button" variant="secondary" aria-pressed={activity === "quiet"} onClick={() => {
            if (activity === "quiet") return;
            setSavedNotice(""); setActivity("quiet"); setPage(undefined);
          }}>Quiet posting · {number(result.activity.quietCandidates)}</Button>
          <Button type="button" variant="secondary" aria-pressed={activity === "recheck"} onClick={() => {
            if (activity === "recheck") return;
            setSavedNotice(""); setActivity("recheck"); setPage(undefined);
          }}>Needs a check · {number(result.activity.stale + result.activity.unchecked + result.activity.unavailable)}</Button>
        </div>
        <p className="fr-meta">{number(result.activity.quiet)} long gaps overall · {number(result.activity.recent)} more recent · {number(result.activity.protected)} protected</p>
      </div>}
      {tab !== "posts" && !linkedAccount && <form className="fr-search" onSubmit={(event) => {
        event.preventDefault();
        searchFor(query.trim());
      }}>
        <label>Name, handle, bio or tag<input value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} /></label>
        {tab === "inventory" && <label>Account filter<select value={filter} onChange={(event) => {
          loading();
          setFilter(event.target.value);
          setPage(0);
        }}>
          <option value="all">All accounts</option><option value="mutual">Followed each other</option>
          <option value="one-way">Didn’t follow you back</option><option value="unreviewed">Awaiting a choice</option>
          <option value="important">Likely or marked important</option><option value="protected">Protected</option>
        </select></label>}
        <label>Sort<select value={sort} onChange={(event) => {
          setPage(undefined); setSort(event.target.value as typeof sort);
        }}>
          <option value="default">{(tab === "activity" && activity === "quiet") || (tab === "removal" && removalMode === "quiet") ? "Oldest public post first" : "Review order"}</option>
          <option value="importance">Strongest importance evidence</option>
        </select></label>
        <Button type="submit" variant="secondary">Find accounts</Button>
      </form>}
      <h2 className="fr-results-heading" ref={listHeading} tabIndex={-1}>{linkedAccount ? "Account evidence" : tab === "review" ? reviewCohortCopy[cohort].title : tabs[tab]}</h2>
      {(result === undefined || Boolean(result && !groupLoaded)) && !error && <p role="status" data-skeleton="rows">Opening the private snapshot…</p>}
      {result === null && <><p>Import the review snapshot from your existing X archive to begin.</p><ImportSnapshot onSuccess={retry} /></>}
      {result && groupLoaded && (
        <>
          <p className="fr-meta">
            {!linkedAccount && pageRange && <><strong>{pageRange}</strong> · </>}
            {result.partial ? "Partial archive from " : "Archive from "}{formatDate(result.generated)}
          </p>
          {!linkedAccount && tab !== "posts" && ((tab === "review" && cohort === "both" && !search && result.cohorts.both > 0) || result.groupFlags.canUndo) &&
            <details className="fr-group-action">
              <summary>Group review actions</summary>
              {tab === "review" && cohort === "both" && !search && result.cohorts.both > 0 && <>
                <Button type="button" variant="primary" disabled={groupBusy} onClick={() => void saveGroup("flag")}>
                  Flag all {number(result.cohorts.both)} to go
                </Button>
                <p className="fr-meta">Saves one group flag in Composer. You can undo it here. Your follows on X stay as they are.</p>
              </>}
              {result.groupFlags.canUndo && <div className="fr-actions">
                <a href={`${followingReview}?view=flagged`}>{number(result.groupFlags.count)} flagged by group</a>
                <Button type="button" variant="secondary" disabled={groupBusy} onClick={() => void saveGroup("undo")}>
                  Undo last group flag
                </Button>
              </div>}
            </details>}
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
              {search && <p className="fr-meta">Showing results for {search} · <button type="button" onClick={() => searchFor("")}>Clear search</button></p>}
              {result.accounts.length === 0 && <p>No accounts match these filters.</p>}
              <ul className="fr-list fr-account-list" role="list">
                {result.accounts.map((account) => <AccountReview key={`${account.id}:${account.groupFlagged}:${account.response?.revision ?? 0}`} account={account} etag={result.etag} expanded={Boolean(linkedAccount)} removal={tab === "removal"}
                  onTag={linkedAccount ? undefined : searchFor}
                  onSaved={(response) => {
                    setError("");
                    setSavedNotice(response.choice ? `Saved as ${socialChoiceLabels[response.choice].toLowerCase()}.` : "Note saved.");
                    setResult((latest) => latest?.etag === result.etag ? {
                      ...latest,
                      accounts: latest.accounts.map((row) => row.id === account.id ? { ...row, response } : row),
                    } : latest);
                    setAttempt((value) => value + 1);
                  }} />)}
              </ul>
            </>
          )}
          {!linkedAccount && result.total > 0 && <nav className="fr-actions fr-pages" aria-label="Result pages">
            <Button type="button" variant="secondary" disabled={result.page === 0}
              onClick={() => changePage(result.page - 1)}>Previous</Button>
            <span>{pageRange}</span>
            <Button type="button" variant="secondary" disabled={(result.page + 1) * result.size >= result.total}
              onClick={() => changePage(result.page + 1)}>Next</Button>
            {tab === "review" && result.page > 0 && <Button type="button" variant="secondary"
              onClick={() => changePage(0)}>Start of group</Button>}
          </nav>}
          {tab === "review" && !linkedAccount && <GroupQuestions key={cohort} result={result} cohort={cohort} />}
          {!linkedAccount && <details className="fr-source">
            <summary>Archive coverage and refresh</summary>
            <p>You followed {number(result.coverage.following)} accounts. {number(result.coverage.mutual)} followed you back. {number(result.coverage.following - result.coverage.mutual)} didn’t follow you back.</p>
            <p>{number(result.coverage.likes)} archived likes. {number(result.coverage.handleBearingLikeLinks)} links included a handle. {number(result.coverage.joinedLikes ?? 0)} likes matched to an account through an archived reply target.</p>
            <p>Source SHA-256 <code>{result.sourceSha}</code></p>
            <ImportSnapshot onSuccess={retry} />
          </details>}
        </>
      )}
    </section>
  );
}
