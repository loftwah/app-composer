import { useEffect, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import type {
  ComposerPriorities,
  ComposerPriorityStatus,
} from "../lib/composer-priorities.ts";

import {
  commandCentreUrl,
  composerProjectRepository,
} from "../lib/composer-priority-decision";

const endpoint = "/_emdash/api/plugins/composer-decisions/priorities";
const sourceEndpoint = "/_emdash/api/plugins/composer-decisions/priority-source";
const formatDate = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Australia/Melbourne",
});
const date = (value: string) =>
  `${formatDate.format(new Date(value))} Melbourne`;

async function read<T>(summary: boolean, signal: AbortSignal) {
  const response = await apiFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary }),
    cache: "no-store",
    signal,
  });
  return parseApiResponse<T>(
    response,
    "Composer priorities could not be loaded.",
  );
}

function usePriorities<T>(summary: boolean) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    void read<T>(summary, request.signal)
      .then((result) => {
        if (!request.signal.aborted) setData(result);
      })
      .catch((reason: unknown) => {
        if (!request.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Try again.");
      });
    return () => request.abort();
  }, [summary, attempt]);
  return {
    data,
    error,
    retry: () => {
      setError("");
      setAttempt((value) => value + 1);
    },
  };
}

function ownerStatus(owner: ComposerPriorityStatus) {
  switch (owner.status) {
    case "pinned":
      return `Pinned by you: ${owner.title}`;
    case "needs-evidence":
      return "You requested further evidence.";
    case "deferred":
      return "You deferred the focus decision.";
    case "delegated":
      return "You delegated the focus decision.";
    case "rejected":
      return "Your feedback put the focus decision on hold.";
    case "recommendation":
      return owner.revision
        ? "Your latest decision leaves the focus open to recommendations."
        : "You have no pinned focus.";
  }
}

export function InboxPriorityLink() {
  const { data } = usePriorities<ComposerPriorityStatus>(true);
  if (!data) return null;
  return (
    <p>
      <a href={data.url}>Composer priorities</a>
      {" · "}
      {ownerStatus(data)}
    </p>
  );
}

type Candidate = ComposerPriorities["candidates"][number];
type SourcePage = ComposerPriorities["portfolio"][number];
type SourceState = SourcePage["state"];

function ProjectIssues({ sources }: { sources: SourcePage[] }) {
  const [repository, setRepository] = useState(() => {
    const linked = new URLSearchParams(window.location.search).get("repo");
    return (sources.find((source) => source.repository === linked) ?? sources[0]).repository;
  });
  const [state, setState] = useState<SourceState>("all");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data?: SourcePage; error?: string }>();
  const initial = state === "all" && page === 1 && attempt === 0
    ? sources.find((source) => source.repository === repository)
    : undefined;
  const requestKey = JSON.stringify([repository, state, page, attempt]);

  useEffect(() => {
    if (initial) return;
    const request = new AbortController();
    void apiFetch(sourceEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repository, state, page }),
      cache: "no-store",
      signal: request.signal,
    }).then((response) => parseApiResponse<SourcePage>(response, "GitHub issues could not be loaded."))
      .then((data) => {
        if (!request.signal.aborted) setLoaded({ key: requestKey, data });
      }).catch(() => {
        if (!request.signal.aborted) setLoaded({ key: requestKey, error: "GitHub issues could not be loaded." });
      });
    return () => request.abort();
  }, [initial, repository, state, page, requestKey]);

  const result = loaded?.key === requestKey ? loaded : undefined;
  const current = initial ?? result?.data;
  const reason = current?.reason ?? result?.error;
  const terms = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const issues = current?.issues.filter((issue) => {
    const text = [`#${issue.number}`, issue.title, issue.milestone ?? "", ...issue.labels].join(" ").toLocaleLowerCase();
    return terms.every((term) => text.includes(term));
  });

  return (
    <section aria-labelledby="priorities-project-issues">
      <h3 id="priorities-project-issues">GitHub issues across projects</h3>
      <div className="priorities-filters">
        <label>Project
          <select value={repository} onChange={(event) => {
            const selected = sources.find((source) => source.repository === event.currentTarget.value);
            if (selected) setRepository(selected.repository);
            setPage(1);
            setAttempt(0);
          }}>
            {sources.map((source) => <option key={source.repository} value={source.repository}>{source.label}</option>)}
          </select>
        </label>
        <label>Status
          <select value={state} onChange={(event) => {
            const value = event.currentTarget.value;
            if (value === "all" || value === "open" || value === "closed") setState(value);
            setPage(1);
            setAttempt(0);
          }}>
            <option value="all">Open and closed</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <label>Search this page
          <input type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder="Title, number or label" />
        </label>
      </div>
      {!current && !reason && <p role="status">Reading GitHub…</p>}
      {reason && (
        <p role="alert">{reason}{" "}<button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></p>
      )}
      {current && !reason && (
        <>
          <p className="priorities-meta" role="status">
            {issues?.length ?? 0} of {current.issues.length} issues on page {page} · Checked {date(current.fetchedAt)}
          </p>
          {issues?.length ? (
            <ul className="priorities-source-list">
              {issues.map((issue) => (
                <li key={issue.id}>
                  <a href={issue.url}>{issue.title}</a>
                  <small>#{issue.number} · {issue.state === "open" ? (issue.blocked ? "Blocked" : "Open") : issue.reason === "not_planned" ? "Closed · Not planned" : "Closed"}</small>
                  {issue.labels.length > 0 && <small>{issue.labels.join(" · ")}</small>}
                </li>
              ))}
            </ul>
          ) : <p>{terms.length ? "No issues match this page’s search." : "No GitHub issues on this page."}</p>}
        </>
      )}
      <nav className="priorities-pagination" aria-label="GitHub issue pages">
        <button type="button" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Previous page</button>
        <button type="button" disabled={!current?.hasNext} onClick={() => setPage((value) => value + 1)}>Next page</button>
        <a href={commandCentreUrl(repository, repository === composerProjectRepository ? "understanding" : undefined)}>Open project in Command centre</a>
        <a href={`https://github.com/${repository}/issues`}>Search all on GitHub</a>
      </nav>
    </section>
  );
}

const evidenceLabels: Record<string, string> = {
  unknown: "insufficient evidence",
  preparation: "supports preparation",
  actionable: "supports reversible work",
  waiting: "waiting on a dependency",
  incident: "incident evidence",
};

function CandidateDetail({ item }: { item: Candidate }) {
  const { assessment } = item;
  const evidenceLabel = assessment && evidenceLabels[assessment.evidenceStatus];
  return (
    <details>
      <summary>
        <span>{item.title}</span>
        <small>
          {item.type} ·{" "}
          {item.state === "unknown"
            ? "Source unavailable"
            : item.blocked
              ? "Blocked"
              : item.state}
          {assessment && !item.current ? " · Earlier assessment" : ""}
        </small>
      </summary>
      <div className="priorities-candidate-body">
        <p>{item.outcome}</p>
        {assessment && (
          <>
            <p>{assessment.rationale}</p>
            {evidenceLabel && <p>Clef’s evidence label was “{evidenceLabel}”.</p>}
            <p>{assessment.limitation}</p>
            <p className="priorities-meta">
              Clef #{assessment.clefRank} · Baseline #{assessment.baselineRank}
              {" · "}Reordered run #{assessment.reorderedClefRank}
            </p>
          </>
        )}
        {item.sourceUpdatedAt && (
          <p className="priorities-meta">
            Source updated {date(item.sourceUpdatedAt)}
          </p>
        )}
        {item.state === "open" && item.assessment && !item.current && (
          <p>The source or assessment age requires another review.</p>
        )}
        {item.labels.length > 0 && (
          <p className="priorities-meta">{item.labels.join(" · ")}</p>
        )}
        <a href={item.sourceUrl}>
          {item.sourceTitle ??
            (item.type === "Issue"
              ? "Open GitHub issue"
              : "Open published Bluesky post")}
        </a>
      </div>
    </details>
  );
}

export function ComposerPriorityPanel({
  openDecision,
}: {
  openDecision: () => void;
}) {
  const { data, error, retry } = usePriorities<ComposerPriorities>(false);
  useEffect(() => {
    if (!data) return;
    const section = window.location.hash.slice(1);
    if (section === "priorities-project-issues" || section === "priorities-evidence") {
      document.getElementById(section)?.scrollIntoView();
    }
  }, [data]);

  return (
    <div className="composer-priorities">
      <header>
        <h2 tabIndex={-1} data-decision-heading>
          Composer priorities
        </h2>
        <p>
          Review the next focus for App Composer against current source
          evidence.
        </p>
      </header>
      {!data && !error && (
        <p role="status">Reading GitHub, Share and Decisions…</p>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={retry}>
            Retry
          </button>
        </p>
      )}
      {data && (
        <>
          <section
            className="priorities-focus"
            aria-labelledby="priorities-focus"
          >
            <div>
              <h3 id="priorities-focus">
                {data.owner.title ?? data.next?.title ?? "No current focus"}
              </h3>
              <p>
                {data.owner.status === "pinned"
                  ? "Your pinned focus"
                  : ownerStatus(data.owner)}
              </p>
              {data.next && <p>{data.next.outcome}</p>}
              {data.owner.status === "pinned" && !data.next && (
                <p>
                  The pinned work is blocked, closed or could not be confirmed.
                  Review your choice.
                </p>
              )}
              {data.recommendation && (
                <p className="priorities-meta">
                  {data.recommendationMethod === "clef"
                    ? "Clef suggests"
                    : "The baseline suggests"}{" "}
                  {data.recommendation.title}.{" "}
                  <a href={data.recommendation.sourceUrl}>View source</a>
                </p>
              )}
              {data.recommendationMethod === "baseline" && (
                <p className="priorities-meta">
                  Clef’s cohort needs a fresh assessment.
                </p>
              )}
              {data.recommendationMethod === "clef" &&
                data.recommendation?.assessment && (
                  <p>{data.recommendation.assessment.rationale}</p>
                )}
              {!data.recommendation && (
                <p className="priorities-meta">
                  Clef’s evaluated sources need a fresh reading or assessment.
                </p>
              )}
              {data.owner.savedAt && (
                <p className="priorities-meta">
                  Decision revision {data.owner.revision} ·{" "}
                  {date(data.owner.savedAt)}
                </p>
              )}
            </div>
            <button
              type="button"
              className="priorities-action"
              onClick={openDecision}
            >
              Review focus decision
            </button>
          </section>
          <section aria-labelledby="priorities-queue">
            <h3 id="priorities-queue">Work and experiments</h3>
            <p className="priorities-meta">
              Clef run order · GitHub checked {date(data.fetchedAt)}
            </p>
            <ul className="priorities-list">
              {data.candidates.map((item) => (
                <li key={item.id}>
                  <CandidateDetail item={item} />
                </li>
              ))}
            </ul>
          </section>
          <ProjectIssues sources={data.portfolio} />
          <section aria-labelledby="priorities-evidence">
            <h3 id="priorities-evidence">Project understanding</h3>
            <p>
              {data.mission}{" "}
              <a href={commandCentreUrl(composerProjectRepository, "understanding")}>Open the project understanding in Command centre</a>
            </p>
            <details>
              <summary>
                What have we learnt from the Bluesky film placement?
              </summary>
              <p>
                Composer is checking whether the published film placement
                produced enough evidence to justify a follow-up. Attributable
                arrivals, listens and returning creators are still unknown.
              </p>
              {data.experiment ? (
                <>
                  <p>
                    Published {date(data.experiment.publishedAt)} · Approval
                    revision {data.experiment.approvalRevision}
                  </p>
                  <ul>
                    {data.experiment.windows.map((window) => (
                      <li key={window.hours}>
                        {window.hours ? `${window.hours} hours` : "Baseline"} ·{" "}
                        {window.status}
                        {window.observedAt && (
                          <>
                            {" "}
                            · {window.likes ?? "unknown"} likes,{" "}
                            {window.replies ?? "unknown"} replies,{" "}
                            {window.reposts ?? "unknown"} reposts,{" "}
                            {window.quotes ?? "unknown"} quotes
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p>
                    <a href={data.experiment.calendarUrl}>
                      Inspect the Share Calendar receipt
                    </a>
                  </p>
                  <p>
                    <a href={data.experiment.evidenceUrl}>
                      Read the experiment record
                    </a>
                  </p>
                </>
              ) : (
                <p>
                  The observation record could not be read in this workspace.
                </p>
              )}
            </details>
            <details>
              <summary>How was the ranking assessed?</summary>
              <p>
                {data.evaluation.model} · {data.evaluation.rubricVersion} ·{" "}
                {date(data.evaluation.evaluatedAt)}
              </p>
              <p>
                The two runs{" "}
                {data.evaluation.comparison.clef[0] ===
                data.evaluation.comparison.reorderedClef[0]
                  ? "agreed on first place"
                  : "chose different first items"}{" "}
                and shared {data.evaluation.comparison.reorderedTop3Agreement}{" "}
                of their top three. They ordered{" "}
                {data.evaluation.comparison.reorderedPairwiseAgreement.matched}{" of "}
                {data.evaluation.comparison.reorderedPairwiseAgreement.compared}{" "}
                candidate pairs the same way. Owner ranking accuracy remains unmeasured.
              </p>
              <a href="https://github.com/loftwah/app-composer/blob/main/src/data/composer-priority-evaluation.json">
                Read the evaluation receipt
              </a>
            </details>
          </section>
        </>
      )}
    </div>
  );
}
