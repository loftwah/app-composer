import "../styles/loading.css";
import { withFinder } from "./admin-finder";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Button } from "@cloudflare/kumo";
import { useRouter } from "@tanstack/react-router";
import type { PluginAdminExports } from "emdash";
import {
  creatorDeskPage, filterWritingDrafts, prepareWritingRun, writingDraftLinks, writingRead, writingDeskRoute, writingDeskScope, writingFormats, writingLanes, writingModes,
  type WritingBrief, type WritingDeskList, type WritingPlanInput, type WritingRecord,
} from "../lib/writing-desk";
import { OpportunityPicker } from "./opportunity-picker";
import { CreatorDeskPage } from "./creator-desk";
import { callDesk } from "./writing-client";
import "./writing-admin.css";

const blank: WritingBrief = {
  project: "", audience: "", outcome: "", format: "article", mode: "source-led",
  evidence: "", text: "",
};

function message(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function PlanPanel() {
  const [lane, setLane] = useState<WritingPlanInput["lane"]>("signal review");
  const [words, setWords] = useState("");
  const [cap, setCap] = useState("");
  const [delegate, setDelegate] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof prepareWritingRun>>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function prepare(event: SyntheticEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatus("");
    setResult(undefined);
    try {
      setResult(await callDesk<ReturnType<typeof prepareWritingRun>>("plan", {
        lane, mode: delegate ? "delegation-proposal" : "manual",
        ...(lane === "Pangram text scan" && words && { words: Number(words) }),
        ...(delegate && lane === "Pangram text scan" && cap && { capCents: Number(cap) }),
      }));
    } catch (error) {
      setStatus(message(error));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(result, null, 2));
      setStatus("Run plan copied.");
    } catch {
      setStatus("Clipboard unavailable. Open the JSON below and copy it.");
    }
  }

  return (
    <section className="wd-plan" aria-labelledby="wd-plan-heading">
      <h2 id="wd-plan-heading">Run on demand</h2>
      <p>Prepare a quote or handoff. Paid operations are manual by default.</p>
      <form onSubmit={prepare}>
        <fieldset disabled={busy}>
          <label>Operation
            <select value={lane} onChange={(event) => {
              setLane(event.target.value as WritingPlanInput["lane"]);
              setDelegate(false);
              setResult(undefined);
              setStatus("");
            }}>
              {writingLanes.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          {lane === "Pangram text scan" && (
            <label>Words in the cleared text
              <input type="number" min={50} max={5000} value={words}
                onChange={(event) => { setWords(event.target.value); setResult(undefined); }} />
            </label>
          )}
          <label className="wd-check">
            <input type="checkbox" checked={delegate} onChange={(event) => {
              setDelegate(event.target.checked);
              setResult(undefined);
            }} />
            Prepare a delegation proposal
          </label>
          {delegate && lane === "Pangram text scan" && (
            <label>Proposed cap in US cents
              <input type="number" min={1} max={10000} value={cap}
                onChange={(event) => { setCap(event.target.value); setResult(undefined); }} />
            </label>
          )}
          <Button type="submit" variant="secondary" disabled={busy}>{busy ? "Preparing…" : "Prepare run plan"}</Button>
        </fieldset>
      </form>
      {result && (
        <div className="wd-result">
          <h3>{result.lane}</h3>
          <p>{result.estimateCents === null ? "Verify the price with the provider." :
            `Estimated usage US$${(result.estimateCents / 100).toFixed(2)}.`}</p>
          <p>{result.direction}</p>
          {delegate && <p>{result.state === "handoff" ? "Ready for review by the runner’s owner." :
            "Keep this manual until the proposed scope and budget qualify."}</p>}
          <Button type="button" variant="secondary" onClick={() => void copy()}>Copy run plan</Button>
          <details><summary>View plan JSON</summary><pre>{JSON.stringify(result, null, 2)}</pre></details>
        </div>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  );
}

function WritingDeskPage() {
  const router = useRouter();
  const [drafts, setDrafts] = useState<WritingDeskList>();
  const [brief, setBrief] = useState<WritingBrief>(blank);
  const [current, setCurrent] = useState<WritingRecord>();
  const [query, setQuery] = useState("");
  const [discarded, setDiscarded] = useState<WritingBrief>();
  const matches = drafts && filterWritingDrafts(drafts.items, query);
  const wordCount = brief.text.match(/\S+/g)?.length ?? 0;
  const [selected, setSelected] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [attempt, setAttempt] = useState(0);
  const draftText = useRef<HTMLTextAreaElement>(null);
  const writeKey = useRef<{ payload: string; requestId: string } | undefined>(undefined);
  const changed = JSON.stringify(brief) !== JSON.stringify(current?.brief ?? blank);
  const reviewLinks = current ? writingDraftLinks(`${current.brief.evidence}\n${current.brief.text}`) : [];

  useEffect(() => {
    const { success, data } = writingRead.safeParse({ id: new URLSearchParams(location.search).get("draft") });
    if (!success) return;
    const controller = new AbortController();
    setBusy(true);
    void callDesk<WritingRecord>("read", data, controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        setCurrent(value);
        setSelected(value.id);
        setBrief(value.brief);
      })
      .catch((cause) => { if (!controller.signal.aborted) setError(message(cause)); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void callDesk<WritingDeskList>("list", {}, controller.signal)
      .then((value) => { if (!controller.signal.aborted) setDrafts(value); })
      .catch((cause) => { if (!controller.signal.aborted) setError(message(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  function loadList() {
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  useEffect(() => {
    if (!changed) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  function edit<K extends keyof WritingBrief>(key: K, value: WritingBrief[K]) {
    setDiscarded(undefined);
    setBrief((previous) => ({ ...previous, [key]: value }));
    setStatus("");
  }

  function updateDraftAddress(id: string | null) {
    const url = new URL(window.location.href);
    if (url.searchParams.get("draft") === id) return;
    if (id) url.searchParams.set("draft", id);
    else url.searchParams.delete("draft");
    router.history.replace(url.pathname + url.search + url.hash);
  }

  async function open(id: string) {
    setBusy(true);
    setError("");
    try {
      const result = await callDesk<WritingRecord>("read", { id });
      setCurrent(result);
      setDiscarded(undefined);
      setBrief(result.brief);
      setStatus("");
      setSelected(result.id);
      updateDraftAddress(result.id);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: SyntheticEvent) {
    event.preventDefault();
    if (busy || !changed) return;
    const id = current?.id ?? selected ?? crypto.randomUUID();
    setSelected(id);
    const revision = current?.revision ?? 0;
    const payload = JSON.stringify({ id, revision, brief });
    if (writeKey.current?.payload !== payload) {
      writeKey.current = { payload, requestId: crypto.randomUUID() };
    }
    setBusy(true);
    setError("");
    try {
      const result = await callDesk<WritingRecord>("save", {
        id, requestId: writeKey.current.requestId, revision, brief,
      });
      setCurrent(result);
      setDiscarded(undefined);
      setBrief(result.brief);
      setStatus(`Saved revision ${result.revision}.`);
      updateDraftAddress(result.id);
      loadList();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function review() {
    if (!current || changed || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await callDesk<WritingRecord>("review", { id: current.id, revision: current.revision });
      setCurrent(result);
      setStatus("Review recorded for this revision.");
      loadList();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function more() {
    if (!drafts?.cursor || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await callDesk<WritingDeskList>("list", { cursor: drafts.cursor });
      const previousIds = new Set(drafts.items.map(({ id }) => id));
      setDrafts({ items: [...drafts.items, ...next.items.filter(({ id }) => !previousIds.has(id))], cursor: next.cursor });
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    updateDraftAddress(null);
    setSelected(undefined);
    setCurrent(undefined);
    setDiscarded(undefined);
    setBrief(blank);
    setStatus("");
    setError("");
  }

  function discardEdits() {
    setDiscarded(brief);
    setBrief(current?.brief ?? blank);
    setStatus("Unsaved edits discarded.");
    draftText.current?.focus();
  }

  return (
    <main className="wd" aria-labelledby="wd-heading">
      <header className="wd-head">
        <h1 id="wd-heading">Writing Desk</h1>
        <p>Keep the brief, source and reviewed copy together. Save only the material you want in this workspace.</p>
        <nav aria-label="Publishing tools">
          <a href={creatorDeskPage}>Creator Desk</a>
          <a href="/_emdash/admin/plugins/composer-stacks/share-calendar">Share Calendar</a>
          <a href="/_emdash/admin/plugins/composer-decisions/review">Decisions</a>
          <a href="https://media.loftwah.com/">Media Studio</a>
        </nav>
      </header>
      <div className="wd-grid">
        <section className="wd-queue" aria-labelledby="wd-queue-heading">
          <h2 id="wd-queue-heading">Private drafts</h2>
          <Button type="button" variant="secondary" disabled={busy || changed} onClick={startOver}>New draft</Button>
          {loading && <p role="status" data-skeleton={drafts ? undefined : "rows"}>Loading drafts…</p>}
          {drafts && drafts.items.length === 0 && <p>Save your first brief to find it here.</p>}
          {drafts && drafts.items.length > 0 && <>
            <label className="wd-search">Search loaded drafts
              <input type="search" autoComplete="off" value={query} maxLength={160} placeholder="Project or purpose"
                onChange={(event) => setQuery(event.target.value)} />
            </label>
            <p className="wd-total" role="status">
              {matches?.length ? `${matches.length} of ${drafts.items.length} loaded` : "No matches in loaded drafts."}
              {drafts.cursor && " · More available"}
            </p>
          </>}
          <ul>{matches?.map((draft) => (
            <li key={draft.id}>
              <button type="button" aria-current={current?.id === draft.id ? "true" : undefined}
                disabled={busy || changed} onClick={() => void open(draft.id)}>
                <strong>{draft.project}</strong>
                <span className="wd-outcome">{draft.outcome}</span>
                <span>{draft.format} · R{draft.revision} · {draft.reviewed ? "Reviewed" : "In progress"}</span>
              </button>
            </li>
          ))}</ul>
          {drafts?.cursor && <Button type="button" variant="secondary" disabled={busy} onClick={() => void more()}>Load more</Button>}
        </section>
        <section aria-labelledby="wd-work-heading">
          <h2 id="wd-work-heading">{current ? `Revision ${current.revision}` : "Prepare a brief"}</h2>
          {reviewLinks.length > 0 && <nav className="wd-draft-links" aria-label="Review links">
            <h3>Review links</h3>
            <ul>{reviewLinks.map(({ href, label }) => (
              <li key={href}><a href={href} target="_blank" rel="noreferrer noopener">{label}</a></li>
            ))}</ul>
          </nav>}
          {error && <p role="alert" className="wd-error">{error} {!drafts && (
            <button type="button" onClick={() => { setError(""); loadList(); }}>Retry</button>
          )}</p>}
          <form onSubmit={save}>
            <fieldset disabled={busy}>
              {!current && !changed && !busy && !loading && drafts && !error &&
                <OpportunityPicker onUse={(value) => {
                  setDiscarded(undefined);
                  setBrief(value);
                  setStatus("Listing copied into this brief. Check the sources before saving.");
                  draftText.current?.focus();
                }} />}
              <div className="wd-fields">
                <label>Project<input required maxLength={120} value={brief.project} onChange={(e) => edit("project", e.target.value)} /></label>
                <label>Audience<input required maxLength={160} value={brief.audience} onChange={(e) => edit("audience", e.target.value)} /></label>
                <label>Medium<select value={brief.format} onChange={(e) => edit("format", e.target.value as WritingBrief["format"])}>
                  {writingFormats.map((option) => <option key={option}>{option}</option>)}
                </select></label>
                <label>Writing method<select value={brief.mode} onChange={(e) => edit("mode", e.target.value as WritingBrief["mode"])}>
                  {writingModes.map((option) => <option key={option}>{option}</option>)}
                </select></label>
              </div>
              <label>What should the audience know or do?<input required maxLength={500} value={brief.outcome} onChange={(e) => edit("outcome", e.target.value)} /></label>
              <label>Evidence<textarea rows={2} maxLength={2000} value={brief.evidence} onChange={(e) => edit("evidence", e.target.value)} />
                <small>Add named Markdown links for sources you want to open during review.</small>
              </label>
              <label>Draft text<textarea ref={draftText} rows={7} maxLength={12000} value={brief.text} onChange={(e) => edit("text", e.target.value)} /></label>
              <div className="wd-meter">
                <strong>{changed ? "Unsaved edits" : current ? "Saved" : "New draft"}</strong>
                <span>{wordCount.toLocaleString()} {wordCount === 1 ? "word" : "words"} · {brief.text.length.toLocaleString()} / 12,000 characters</span>
              </div>
              <details className="wd-draft-preview">
                <summary>Read draft</summary>
                <div className="wd-preview-paper" role="region" aria-label="Draft reading preview">
                  {brief.text.trim()
                    ? <p className="wd-preview-text">{brief.text}</p>
                    : <p>Draft text is empty.</p>}
                </div>
              </details>
              <div className="wd-actions">
                <Button type="submit" variant="primary" disabled={busy || !changed}>Save draft</Button>
                {changed && <Button type="button" variant="secondary" disabled={busy} onClick={discardEdits}>Discard unsaved edits</Button>}
                {discarded && !changed && <Button type="button" variant="secondary" disabled={busy}
                  onClick={() => {
                    setBrief(discarded);
                    setDiscarded(undefined);
                    setStatus("Unsaved edits restored.");
                    draftText.current?.focus();
                  }}>Undo discard</Button>}
                {current && !current.reviewed && <Button type="button" variant="secondary" disabled={busy || changed}
                  onClick={() => void review()}>Mark revision reviewed</Button>}
              </div>
              <p role="status">{status || (!changed && current?.reviewed ? "This revision is reviewed." : "")}</p>
            </fieldset>
          </form>
        </section>
        <PlanPanel />
      </div>
      <details className="wd-connect">
        <summary>Connect an agent</summary>
        <p>Use EmDash MCP with a short-lived token scoped only to <code>{writingDeskScope}</code>. Agents can list, read, save and prepare a plan. Review stays with the workspace owner.</p>
        <p>HTTP clients can use the authenticated plugin API at <code>{writingDeskRoute}</code>.</p>
        <a href="https://github.com/loftwah/app-composer/blob/main/docs/writing-agent.md">Open the portable writing handoff</a>
      </details>
    </main>
  );
}

export const pages: PluginAdminExports["pages"] = withFinder({ "/desk": WritingDeskPage, "/creator": CreatorDeskPage });
