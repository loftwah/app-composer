import "../styles/loading.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@cloudflare/kumo";
import {
  creatorDeskProject, editorialAngles, editorialStages, writingDeskPage, writingDeskScope, writingDraftLinks, writingCapture,
  type WritingBrief, type WritingDeskList, type WritingRecord, type WritingSummary,
} from "../lib/writing-desk";
import { audiencePage } from "../lib/bluesky-audience-contract";
import { callDesk } from "./writing-client";
import "./creator-desk.css";

const stageLabels = { lead: "Leads", test: "Testing", produce: "Production", learn: "Follow-up", park: "Parked" };
const angleLabels = { independent: "Independent story", "field-test": "Test Depot on this workload", walkthrough: "Teach a Depot workflow" };
const stagesForWork = {
  lead: "Find a primary source and a question someone actually has.",
  test: "Run the smallest reproducible test. Keep the command, output and limits.",
  produce: "Open the draft, record the proof and cut the episode.",
  learn: "Check the placement and learner response. Save the next question.",
  park: "Revisit when the evidence or audience need changes.",
};
const starter: WritingBrief = {
  project: creatorDeskProject, format: "script", mode: "source-led", audience: "Developers building and shipping software",
  outcome: "", evidence: "", text: "", editorialStage: "lead", editorialAngle: "independent", editorialTest: "",
};
const linkarooieReview = "https://github.com/loftwah/depot-educator-lab/issues/71#issuecomment-7440814646";
const linkarooieLead: WritingBrief = {
  ...starter, outcome: "Can you find the first useful failure in a Linkarooie background job?",
  evidence: `[Linkarooie media review](${linkarooieReview})\n[Archived CI exercise source](https://github.com/loftwah/depot-educator-lab/tree/2ad96bb/academy/linkarooie)`,
  editorialStage: "test",
  editorialTest: "Run the CI exercise, compare the real red and green output, and ask a learner to explain the failure.",
};

type ReleaseField = keyof NonNullable<WritingBrief["editorialRelease"]>;
const releaseFields = [
  ["placement", "Channels and accounts", "e.g. YouTube master, Loftwah X thread, Bluesky clip, TikTok or IG Reel"],
  ["disclosure", "Relationship to disclose", "Record the accurate affiliation and wording for this placement."],
  ["callToAction", "Viewer’s next action", "What can a developer try after watching?"],
  ["activation", "Activation event and evidence", "What counts as success, and who can observe it?"],
  ["handoff", "Production handoff", "Owner, needed asset, due date or blocker"],
  ["receipt", "Released placement and receipt", "Permalink, actual publication time and creative revision"],
  ["day7", "Seven-day observations", "Source, denominator, learner questions and the next experiment"],
  ["day30", "Thirty-day observations", "Activation, return usage, missing coverage and follow-up"],
] as const satisfies ReadonlyArray<readonly [ReleaseField, string, string]>;

const pluginRoot = "/_emdash/admin/plugins/";
const calendar = pluginRoot + "composer-stacks/share-calendar";
const connections = pluginRoot + "composer-stacks/share-connections";
const decisions = pluginRoot + "composer-decisions/review";
const outcomes = pluginRoot + "composer-stacks/outcomes";

function failure(error: unknown) {
  return error instanceof Error ? error.message : "The desk could not finish that request. Try again.";
}

function upsertStory(rows: WritingSummary[], story: WritingRecord) {
  const { brief, id, revision, reviewed, updatedAt } = story;
  return [
    { id, revision, reviewed, updatedAt, project: brief.project, outcome: brief.outcome, format: brief.format,
      editorialStage: brief.editorialStage, editorialAngle: brief.editorialAngle },
    ...rows.filter((row) => row.id !== id),
  ];
}

async function loadStories(cursor: string | undefined, signal?: AbortSignal) {
  let page: WritingDeskList;
  let reads = 0;
  do {
    page = await callDesk<WritingDeskList>("list", { project: creatorDeskProject, cursor }, signal);
    cursor = page.cursor;
    reads++;
  } while (page.items.length === 0 && cursor && reads < 4);
  return page;
}

export function CreatorDeskPage() {
  const [stories, setStories] = useState<WritingDeskList>();
  const [current, setCurrent] = useState<WritingRecord>();
  const [brief, setBrief] = useState<WritingBrief>(starter);
  const [filter, setFilter] = useState("active");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [listError, setListError] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const formRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const pending = useRef<{ id: string; requestId: string; payload: string } | undefined>(undefined);
  const changed = JSON.stringify(brief) !== JSON.stringify(current?.brief ?? starter);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setListError("");
    void loadStories(undefined, controller.signal).then((page) => {
      if (!controller.signal.aborted) setStories(page);
    }).catch((cause) => {
      if (!controller.signal.aborted) setListError(failure(cause));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [refresh]);

  async function more() {
    if (!stories?.cursor || busy) return;
    setBusy(true);
    setListError("");
    try {
      const next = await loadStories(stories.cursor);
      const seen = new Set(stories.items.map(({ id }) => id));
      setStories({ items: [...stories.items, ...next.items.filter(({ id }) => !seen.has(id))], cursor: next.cursor });
    } catch (cause) {
      setListError(failure(cause));
    } finally {
      setBusy(false);
    }
  }

  function edit<K extends keyof WritingBrief>(key: K, value: WritingBrief[K]) {
    setBrief((previous) => ({ ...previous, [key]: value }));
    setStatus("");
  }

  function focusEditor() {
    formRef.current?.scrollIntoView({ block: "start" });
    requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  }

  function start() {
    setCurrent(undefined);
    setBrief(starter);
    pending.current = undefined;
    setStatus("");
    setError("");
    focusEditor();
  }

  function usePilot() {
    setBrief({ ...linkarooieLead });
    setCurrent(undefined);
    pending.current = undefined;
    setStatus("Pilot loaded. Save the private brief when ready.");
    setError("");
    focusEditor();
  }

  async function open(id: string) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const story = await callDesk<WritingRecord>("read", { id });
      if (story.brief.project !== creatorDeskProject) throw Error("This draft moved to another project. Refresh the queue.");
      setBrief(story.brief);
      setCurrent(story);
      pending.current = undefined;
      focusEditor();
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setBusy(false);
    }
  }

  async function captureReference(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || changed) return;
    setError("");
    setStatus("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = writingCapture.safeParse({
      url: data.get("url"), observed: data.get("observed"), hypothesis: data.get("hypothesis"),
    });
    if (!input.success) {
      setError("Enter a direct HTTPS link to an X post and what caught your eye.");
      return;
    }
    setBusy(true);
    try {
      const { draft, created } = await callDesk<{ draft: WritingRecord; created: boolean }>("capture", input.data);
      setCurrent(draft);
      setBrief(draft.brief);
      setStories((previous) => ({ ...previous, items: upsertStory(previous?.items ?? [], draft) }));
      pending.current = undefined;
      setFilter(draft.brief.editorialStage === "park" ? "park" : "active");
      setStatus(created ? "Private reference saved." : "Opened the existing reference.");
      form.reset();
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !changed || !stories) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const payload = JSON.stringify(brief);
      if (pending.current?.payload !== payload) pending.current = {
        id: current?.id ?? pending.current?.id ?? crypto.randomUUID(), requestId: crypto.randomUUID(), payload,
      };
      const { id, requestId } = pending.current;
      const story = await callDesk<WritingRecord>("save", { id, requestId, revision: current?.revision ?? 0, brief });
      setCurrent(story);
      setBrief(story.brief);
      setStories((previous) => ({ ...previous, items: upsertStory(previous?.items ?? [], story) }));
      setFilter(story.brief.editorialStage === "park" ? "park" : "active");
      setStatus(`Saved revision ${story.revision} in ${stageLabels[story.brief.editorialStage ?? "lead"]}.`);
      pending.current = undefined;
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setBusy(false);
    }
  }

  const savedLinks = current ? writingDraftLinks([current.brief.evidence, current.brief.editorialRelease?.receipt].join("\n")) : [];
  const visible = stories?.items.filter((row) => filter === "active"
    ? row.editorialStage !== "park"
    : (row.editorialStage ?? "lead") === filter);

  return <main className="cd" aria-labelledby="cd-title">
    <header className="cd-head">
      <div><p>{creatorDeskProject}</p><h1 id="cd-title">Creator Desk</h1></div>
      <Button variant="primary" type="button" disabled={busy || changed || !stories} onClick={start}>Capture a lead</Button>
    </header>
    <div className="cd-columns">
      <section className="cd-queue" aria-labelledby="cd-queue-title">
        <div className="cd-section-title"><h2 id="cd-queue-title">Story queue</h2>
          <button className="cd-link" type="button" disabled={loading || busy || changed}
            onClick={() => setRefresh((value) => value + 1)}>Refresh</button></div>
        <label className="cd-filter">Show
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="active">All active stories</option>
            {editorialStages.map((stage) => <option key={stage} value={stage}>{stageLabels[stage]}</option>)}
          </select>
        </label>
        {loading && <p role="status" data-skeleton={stories ? undefined : "rows"}>Loading private stories…</p>}
        {listError && <p role="alert">{listError}</p>}
        {!loading && !listError && stories && !visible?.length &&
          <p className="cd-empty">{stories.cursor ? "No matching stories in this batch. Check older briefs or capture a lead." :
            "No stories in this view. Capture a lead or choose another stage."}</p>}
        {!loading && stories?.items.length === 0 && !stories.cursor && !changed && <div className="cd-pilot">
          <a href={linkarooieReview}>Linkarooie pilot evidence</a>
          <Button type="button" variant="secondary" disabled={busy} onClick={usePilot}>Use the Linkarooie brief</Button>
        </div>}
        <ul>{visible?.map((row) => <li key={row.id}>
          <button type="button" disabled={busy || changed || loading} onClick={() => void open(row.id)} aria-current={current?.id === row.id ? "true" : undefined}>
            <span className="cd-stage" data-stage={row.editorialStage ?? "lead"}>{stageLabels[row.editorialStage ?? "lead"]}</span>
            <strong>{row.outcome}</strong>
            <small>{row.editorialAngle ? angleLabels[row.editorialAngle] + " · " : ""}Revision {row.revision}{row.reviewed && " · Reviewed"}</small>
          </button>
        </li>)}</ul>
        {stories?.cursor && <Button type="button" variant="secondary" disabled={busy || loading} onClick={() => void more()}>Load older briefs</Button>}
      </section>

      <section className="cd-editor" ref={formRef} aria-labelledby="cd-edit-title">
        <div className="cd-section-title"><h2 id="cd-edit-title">{current ? "Edit story" : "Capture a lead"}</h2>
          {current && <a href={writingDeskPage + "?" + new URLSearchParams({ draft: current.id })}>Open saved draft ↗</a>}</div>
        {savedLinks.length > 0 && <nav className="cd-sources" aria-label="Saved sources and receipts">
          {savedLinks.map(({ label, href }) => <a key={href} href={href} target="_blank" rel="noreferrer">{label} ↗</a>)}
        </nav>}
        <details className="cd-release">
          <summary>Capture an X post</summary>
          <form onSubmit={captureReference}>
            <fieldset disabled={busy || changed || !stories}>
              <label>X post link<input name="url" inputMode="url" maxLength={512} required /></label>
              <label>What caught your eye?<textarea name="observed" rows={2} maxLength={400} required /></label>
              <label>What could you try? (optional)<textarea name="hypothesis" rows={2} maxLength={400} /></label>
              <div className="cd-actions"><Button variant="primary" type="submit">Save X reference</Button></div>
            </fieldset>
            {changed && <p>Save or discard your draft edits before capturing a reference.</p>}
          </form>
        </details>
        <form onSubmit={save}>
          <fieldset disabled={busy || !stories || loading}>
            <label>Audience question or working headline<input ref={titleRef} required maxLength={500} value={brief.outcome}
              placeholder="What happens to build time when the cache is cold?" onChange={(e) => edit("outcome", e.target.value)} /></label>
            <div className="cd-fields">
              <label>Stage<select value={brief.editorialStage ?? "lead"} onChange={(e) => edit("editorialStage", e.target.value as WritingBrief["editorialStage"])}>
                {editorialStages.map((stage) => <option value={stage} key={stage}>{stageLabels[stage]}</option>)}
              </select></label>
              <label>Editorial angle<select value={brief.editorialAngle ?? "independent"} onChange={(e) => edit("editorialAngle", e.target.value as WritingBrief["editorialAngle"])}>
                {editorialAngles.map((angle) => <option value={angle} key={angle}>{angleLabels[angle]}</option>)}
              </select></label>
            </div>
            <p className="cd-tip">{stagesForWork[brief.editorialStage ?? "lead"]}</p>
            <label>Who is it for?<input required maxLength={160} value={brief.audience} onChange={(e) => edit("audience", e.target.value)} /></label>
            <label>Sources and evidence<textarea rows={3} maxLength={2000} value={brief.evidence}
              placeholder="Add the original link, release or observation. Include the repo, commit or footage when you have proof."
              onChange={(e) => edit("evidence", e.target.value)} /></label>
            <label>Test or next action<textarea rows={2} maxLength={1000} value={brief.editorialTest ?? ""}
              placeholder="What would make this claim hold up? What can the viewer try?"
              onChange={(e) => edit("editorialTest", e.target.value)} /></label>
            <details className="cd-release">
              <summary>Distribution and follow-up</summary>
              <div>{releaseFields.map(([key, label, hint]) => <label key={key}>{label}
                <textarea rows={2} maxLength={["receipt", "day7", "day30"].includes(key) ? 1000 : 500}
                  value={brief.editorialRelease?.[key] ?? ""} placeholder={hint}
                  onChange={(e) => edit("editorialRelease", { ...brief.editorialRelease, [key]: e.target.value })} />
              </label>)}</div>
            </details>
            <div className="cd-actions">
              <Button variant="primary" type="submit" disabled={!changed}>{current ? "Save changes" : "Save private lead"}</Button>
              {changed && <Button variant="secondary" type="button" onClick={() => {
                setBrief(current?.brief ?? starter); setError(""); setStatus("");
              }}>Discard edits</Button>}
            </div>
          </fieldset>
          {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
        </form>
      </section>
    </div>
    <section className="cd-week" aria-labelledby="cd-week-title">
      <h2 id="cd-week-title">Weekly production run</h2>
      <ol>
        <li><strong>Monday · Commission</strong><p>Choose a question, check the source and commit to one experiment.</p><a href={decisions}>Review decisions</a></li>
        <li><strong>Tuesday · Test</strong><p>Capture the baseline, changed run and an example where the idea fails.</p><a href="https://github.com/loftwah/depot-educator-lab">Open the lab</a></li>
        <li><strong>Wednesday · Record</strong><p>Record the proof and cut the explanation around the outcome.</p><a href="https://media.loftwah.com/">Open Media Studio</a></li>
        <li><strong>Thursday · Release</strong><p>Check the account, master, captions and first action. Prepare each channel cut.</p><a href={calendar}>Open Share Calendar</a></li>
        <li><strong>Friday · Learn</strong><p>Check actual responses, completed actions and the question worth following up.</p><a href={audiencePage}>Audience inbox</a> · <a href={outcomes}>Outcomes</a></li>
      </ol>
    </section>
    <nav className="cd-foot" aria-label="Creator resources"><a href={connections}>Channel connections</a>
      <a href={linkarooieReview}>Linkarooie review package</a>
      <a href="https://github.com/loftwah/depot-educator-lab/issues/71">Editorial programme</a>
      <details><summary>Use your agent</summary><p>Connect with <code>{writingDeskScope}</code>. Use <code>capture</code> for a direct X post link. List briefs for <strong>{creatorDeskProject}</strong>,
        read a story by ID, then save its new stage, angle, source and next test against the current revision.</p></details>
    </nav>
  </main>;
}
