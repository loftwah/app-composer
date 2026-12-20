import "../styles/loading.css";
import { Explain } from "../components/Explain";
import { Button } from "@cloudflare/kumo";
import { useRouter } from "@tanstack/react-router";
import { comparePriorityOrders } from "../lib/composer-priority-agreement.mjs";
import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { ownerFocusStatus, useComposerPriorities } from "../lib/composer-priority-client";
import type { ComposerPriorities, ComposerPriorityStatus, InboxPriority } from "../lib/composer-priorities.ts";
import type { ComposerPrioritiesResponse } from "./decisions.ts";

import {
  commandCentreUrl,
  composerIssueReviewUrl,
  composerProjectRepository,
  priorityDecisionId,
  priorityIssueForChoice,
  priorityReceiptTiming,
} from "../lib/composer-priority-decision";
import { decisionResponseUrl } from "../lib/portfolio-decision-contract";
import {
  linkedPrioritySourceQuery,
  normalizePrioritySourceQuery,
  prioritySourceQueryLimit,
  prioritySourceMaxPage,
} from "../lib/priority-source-query";

const sourceEndpoint = "/_emdash/api/plugins/composer-decisions/priority-source";
const formatDate = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Australia/Melbourne",
});
const date = (value: string) =>
  `${formatDate.format(new Date(value))} Melbourne`;

export function InboxPriorityLink() {
  const { data } = useComposerPriorities<ComposerPriorityStatus>(true);
  if (!data) return null;
  const issue = data.status === "pinned" ? priorityIssueForChoice(data.candidate) : undefined;
  return (
    <div>
      <p>
        <a href={data.url}>Composer priorities</a>
        {" · "}{ownerFocusStatus(data)}
        {data.directionRevision && <>
          {" · "}<a href={decisionResponseUrl(priorityDecisionId, data.directionRevision)}>Saved direction</a>
        </>}
      </p>
      {issue && (
        <p>
          <a href={composerIssueReviewUrl(composerProjectRepository, issue.number)}>Review pinned issue #{issue.number}</a>
          {" · "}<InboxReleaseReceipt
            key={`${data.directionRevision}:${issue.number}`}
            issueNumber={issue.number}
            directionRevision={data.directionRevision}
          />
        </p>
      )}
    </div>
  );
}

function InboxReleaseReceipt({ issueNumber, directionRevision }: {
  issueNumber: number;
  directionRevision: number | null;
}) {
  const { data, error } = useComposerPriorities<InboxPriority>(true, true);
  if (error) return <span role="status">Recent release history could not be checked.</span>;
  if (!data) return <span role="status">Checking recent release receipts…</span>;
  if (data.issueNumber !== issueNumber || data.directionRevision !== directionRevision) {
    return <span role="status">The saved direction changed. Open Composer priorities for the latest.</span>;
  }
  return <>
    {data.delivery ? <>
      <a href={data.delivery.url}>{data.delivery.title}</a>
      {" · "}{data.delivery.stage === "verified" ? "Live behaviour checked" : "Deployment recorded"}
      {" · "}{priorityReceiptTiming(data.delivery.createdAt, data.directionSavedAt)}
      {" · "}<time dateTime={data.delivery.createdAt}>{date(data.delivery.createdAt)}</time>
      {data.delivery.verificationScope && <> {data.delivery.verificationScope}</>}
    </> : !data.deliveryUnavailable && "No related receipt in the recent sample."}
    {data.deliveryUnavailable && <span role="status">
      {data.delivery && " · "}Recent release history could not be fully checked.
    </span>}
  </>;
}

type Candidate = ComposerPriorities["candidates"][number];
type SourcePage = ComposerPriorities["portfolio"][number];
type SourceState = SourcePage["state"];

function ProjectIssues({ sources, search, openDecision }: { sources: SourcePage[]; search: string; openDecision: () => void }) {
  const router = useRouter();
  const params = new URLSearchParams(search);
  const linkedRepositories = params.getAll("repo");
  const linked = linkedRepositories.length === 1
    ? sources.find((source) => source.repository === linkedRepositories[0])
    : undefined;
  const repository = (linked ?? sources[0]).repository;
  const requestedState = params.get("issueStatus");
  const state: SourceState = requestedState === "open" || requestedState === "closed" ? requestedState : "all";
  const requestedPage = Number(params.get("issuePage"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 1 && requestedPage <= prioritySourceMaxPage ? requestedPage : 1;
  const query = params.has("issueQuery")
    ? normalizePrioritySourceQuery(params.get("issueQuery") ?? "")
    : linkedPrioritySourceQuery(params, repository);
  const [searchText, setSearchText] = useState(query);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => setSearchText(query), [query, repository]);

  function update(next: { repository?: string; state?: SourceState; page: number; query?: string }) {
    const url = new URL(window.location.href);
    url.hash = "priorities-project-issues";
    url.searchParams.set("repo", next.repository ?? repository);
    url.searchParams.set("issueStatus", next.state ?? state);
    url.searchParams.set("issuePage", String(next.page));
    if (next.query !== undefined) {
      url.searchParams.delete("issue");
      if (next.query) url.searchParams.set("issueQuery", next.query);
      else url.searchParams.delete("issueQuery");
    }
    setAttempt(0);
    void router.navigate({
      href: url.pathname + url.search + url.hash,
      replace: true,
      resetScroll: false,
      hashScrollIntoView: false,
    });
  }
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data?: SourcePage; error?: string }>();
  const initial = !query && state === "all" && page === 1 && attempt === 0
    ? sources.find((source) => source.repository === repository)
    : undefined;
  const requestKey = JSON.stringify([repository, state, page, query, attempt]);

  useEffect(() => {
    if (initial) return;
    const request = new AbortController();
    void apiFetch(sourceEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repository, state, page, query: query || undefined }),
      cache: "no-store",
      signal: request.signal,
    }).then((response) => parseApiResponse<SourcePage>(response, "GitHub issues could not be loaded."))
      .then((data) => {
        if (!request.signal.aborted) setLoaded({ key: requestKey, data });
      }).catch(() => {
        if (!request.signal.aborted) setLoaded({ key: requestKey, error: "GitHub issues could not be loaded." });
      });
    return () => request.abort();
  }, [initial, repository, state, page, query, requestKey]);

  const result = loaded?.key === requestKey ? loaded : undefined;
  const current = initial ?? result?.data;
  const reason = current?.reason ?? result?.error;
  const issues = current?.issues ?? [];

  return (
    <section aria-labelledby="priorities-project-issues">
      <h3 id="priorities-project-issues" tabIndex={-1}>GitHub issues across projects</h3>
      {repository === composerProjectRepository && (
        <Button type="button" variant="secondary" onClick={openDecision}>Open the focus decision from these issues</Button>
      )}
      <div className="priorities-filters">
        <label>Project
          <select value={repository} onChange={(event) => {
            const selected = sources.find((source) => source.repository === event.currentTarget.value);
            if (selected) update({ repository: selected.repository, query: "", page: 1 });
          }}>
            {sources.map((source) => <option key={source.repository} value={source.repository}>{source.label}</option>)}
          </select>
        </label>
        <label>Status
          <select value={state} onChange={(event) => {
            const value = event.currentTarget.value;
            if (value === "all" || value === "open" || value === "closed") update({ state: value, page: 1 });
          }}>
            <option value="all">Open and closed</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </label>
      </div>
      <form className="priorities-filters priorities-search" onSubmit={(event) => {
        event.preventDefault();
        const value = normalizePrioritySourceQuery(searchText);
        setSearchText(value);
        update({ query: value, page: 1 });
      }}>
        <label>Search this project’s issues
          <input ref={searchInput} type="search" value={searchText} maxLength={prioritySourceQueryLimit} onChange={(event) => setSearchText(event.currentTarget.value)} placeholder="Title, description or #123" />
        </label>
        <button type="submit">Search GitHub</button>
        {query && <button type="button" onClick={() => {
          setSearchText("");
          searchInput.current?.focus();
          update({ query: "", page: 1 });
        }}>Clear search</button>}
      </form>
      {!current && !reason && <p role="status" data-skeleton="rows">{query ? "Searching GitHub…" : "Reading GitHub…"}</p>}
      {reason && (
        <p role="alert">{reason}{" "}<button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></p>
      )}
      {current && !reason && (
        <>
          <p className="priorities-meta" role="status">
            {issues.length} {query ? "search result" : "issue"}{issues.length === 1 ? "" : "s"} on page {page} · Checked {date(current.fetchedAt)}
            {current.incomplete && " · GitHub returned a partial result. More issues may match."}
          </p>
          {issues.length > 0 ? (
            <ul className="priorities-source-list">
              {issues.map((issue) => (
                <li key={issue.id}>
                  <a href={issue.url}>{issue.title}</a>
                  <small>#{issue.number} · {issue.state === "open" ? (issue.blocked ? "Blocked" : "Open") : issue.reason === "not_planned" ? "Closed · Not planned" : "Closed"}</small>
                  {issue.labels.length > 0 && <small>{issue.labels.join(" · ")}</small>}
                </li>
              ))}
            </ul>
          ) : <p>{current.incomplete
            ? "GitHub has not returned any matches yet."
            : query ? "No issues match this search." : "No GitHub issues on this page."}</p>}
        </>
      )}
      <nav className="priorities-pagination" aria-label="GitHub issue pages">
        <button type="button" disabled={page === 1} onClick={() => update({ page: page - 1 })}>Previous page</button>
        <button type="button" disabled={!current?.hasNext || page >= prioritySourceMaxPage} onClick={() => update({ page: page + 1 })}>Next page</button>
        <a href={commandCentreUrl(repository, repository === composerProjectRepository ? "understanding" : undefined,
          new URLSearchParams({ issueStatus: state, issuePage: String(page), issueQuery: query }))}>Open project in Command centre</a>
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

const criteria = [
  ["mission", "Mission fit"],
  ["value", "Owner and customer value"],
  ["urgency", "Urgency"],
  ["dependencies", "Dependency impact"],
  ["evidence", "Evidence quality"],
  ["feasibility", "Feasibility"],
] as const;

function SavedClefScores({ assessment }: { assessment: NonNullable<Candidate["assessment"]> }) {
  return (
    <details className="priorities-score-detail">
      <summary>Clef scores from the original run</summary>
      <p className="priorities-meta">Criteria use a 0–4 scale.</p>
      <dl className="priorities-score-list">
        {criteria.map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{assessment.factors[key]}</dd>
          </div>
        ))}
      </dl>
      <p>Weighted score {assessment.score} out of 100.</p>
      <p className="priorities-meta">
        Evidence-choice confidence margin {assessment.confidence} on a 0–1 scale.
      </p>
    </details>
  );
}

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
            <SavedClefScores assessment={assessment} />
          </>
        )}
        {item.sourceUpdatedAt && (
          <p className="priorities-meta">
            Source updated {date(item.sourceUpdatedAt)}
          </p>
        )}
        {assessment && item.assessmentSource === "changed" && (
          <p>The current source evidence differs from the saved assessment.</p>
        )}
        {assessment && item.assessmentSource === "closed" && (
          <p>The source issue has closed since this assessment.</p>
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

function PriorityRankTable({ candidates }: { candidates: Candidate[] }) {
  return (
    <table className="priorities-rank-table">
      <caption>Saved ranks by candidate</caption>
      <thead>
        <tr>
          <th scope="col">Candidate</th>
          <th scope="col">GitHub baseline</th>
          <th scope="col">Clef</th>
          <th scope="col">Reversed input</th>
        </tr>
      </thead>
      <tbody>
        {candidates.map(({ id, title, sourceUrl, assessment }) => assessment && (
          <tr key={id}>
            <th scope="row"><a href={sourceUrl}>{title}</a></th>
            <td>{assessment.baselineRank}</td>
            <td>{assessment.clefRank}</td>
            <td>{assessment.reorderedClefRank}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const prioritySourceLabels = {
  matches: "Same source revision",
  changed: "Source revision changed",
  closed: "Issue closed",
  unavailable: "Source unavailable",
  unassessed: "No saved assessment",
};

function PrioritySourceGaps({ candidates, gaps }: {
  candidates: Candidate[];
  gaps: ComposerPriorities["recommendationEvidence"]["sourceGaps"];
}) {
  if (!gaps.length) return null;
  const experimentLabels: Partial<typeof prioritySourceLabels> = {
    changed: "See which observation inputs changed",
    unavailable: "Observation record unavailable",
  };
  return (
    <details>
      <summary>Source gaps for Clef’s saved ranking ({gaps.length} of {candidates.length})</summary>
      <ul className="priorities-source-list">
        {gaps.map(({ id, state }) => {
          const item = candidates.find((candidate) => candidate.id === id);
          if (!item) return null;
          const experiment = item.type === "Experiment";
          return (
            <li key={id}>
              <a href={experiment ? "#priorities-film-evidence" : item.sourceUrl}>{item.title}</a>
              <small>{(experiment && experimentLabels[state]) || prioritySourceLabels[state]}</small>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function PublicIssueTrial({ trial }: { trial: ComposerPriorities["evaluation"]["publicIssueTrial"] }) {
  const { reorderedPairwiseAgreement, reorderedTop3Agreement } = trial.comparison;
  const gaps = trial.sources.filter(({ state }) => state !== "matches");
  const repeatability = trial.repeatability;
  const repeatAcrossOrders = repeatability?.acrossOrders[1]?.pairwiseAgreement;
  return (
    <details>
      <summary>Clef trial on public issues</summary>
      <p>
        {date(trial.evaluatedAt)} · {trial.rubricMatches ? "Current rubric" : "Earlier rubric"}
      </p>
      <p>
        The two input orders agreed on {reorderedPairwiseAgreement.matched} of{" "}
        {reorderedPairwiseAgreement.compared} pairs and shared {reorderedTop3Agreement} of their top three.
      </p>
      {repeatability && repeatAcrossOrders && (
        <p>
          The {date(repeatability.evaluatedAt)} repeat agreed with the original trial on{" "}
          {repeatability.sameInput.map(({ pairwiseAgreement: { matched, compared } }) =>
            `${matched} of ${compared}`).join(" and ")} pairs for the same input orders. The two input orders in the repeat agreed on{" "}
          {repeatAcrossOrders.matched} of {repeatAcrossOrders.compared} pairs.{" "}
          <a href={repeatability.url}>Read the repeatability report</a>
        </p>
      )}
      {repeatability?.candidateRanks?.length ? (
        <details>
          <summary>Compare rankings by issue</summary>
          <p>Where a rank changed on repeat, both positions are shown.</p>
          <ul className="priorities-source-list">
            {repeatability.candidateRanks.map(({ id, baselineRank, clef }) => {
              const source = trial.sources.find((issue) => issue.id === id);
              if (!source) return null;
              return (
                <li key={id}>
                  <a href={source.url}>{source.title}</a>
                  <small>
                    Baseline {baselineRank}
                    {clef.map(({ order, firstRank, repeatRank }) => (
                      <span key={order}>
                        {" · "}{order === "original" ? "Original input" : "Reversed input"} {firstRank}
                        {repeatRank !== firstRank && <> then {repeatRank}</>}
                      </span>
                    ))}
                  </small>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}
      {trial.averageRankComparison && (
        <details>
          <summary>Average ranks across both input orders</summary>
          <p>Each input order gets equal weight. Receipt coverage excludes benchmark work.</p>
          <ul className="priorities-source-list">
            {trial.averageRankComparison.map(({ trial: round, included, tieAtCut, windows }) => (
              <li key={round}>
                <strong>{round === "first" ? "First trial" : "Repeat"}</strong>
                <span>
                  {tieAtCut
                    ? <>{included.length} issues inside the top three. {tieAtCut.candidates.length} candidates tied for {tieAtCut.slots} remaining {tieAtCut.slots === 1 ? "place" : "places"}.</>
                    : "Three issues made the shortlist."}
                </span>
                {tieAtCut && <small>
                  {tieAtCut.candidates.map((id, index) => {
                    const source = trial.sources.find((issue) => issue.id === id);
                    return source && <span key={id}>
                      {index > 0 && ", "}<a href={source.url}>{id.replace("issue-", "#")}</a>
                    </span>;
                  })}
                </small>}
                {windows.map(({ minutes, minimum, maximum }) => (
                  <small key={minutes}>{minutes} minutes · {minimum === maximum ? minimum : `${minimum}–${maximum}`} of 3 with receipts</small>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}
      {trial.receiptWindows && repeatability && (
        <>
          <p>Release receipts for each ranking’s top three, excluding benchmark work.</p>
          <ul className="priorities-source-list">
            {trial.receiptWindows.map(({ minutes, baseline, clef, verified, matchingIssues }, index) => (
              <li key={minutes}>
                <strong>{index === 0 ? "First" : "Next"} {minutes} minutes</strong>
                <span>Deployments · Baseline {baseline}/3 · Clef {clef.join("–")}/3</span>
                <small>Live verification · Baseline {verified.baseline}/3 · Clef {verified.clef.join("–")}/3</small>
                {matchingIssues.length > 0 && (
                  <details>
                    <summary>{index === 0 ? "First" : "Second"} window receipts</summary>
                    <ul className="priorities-source-list">
                      {matchingIssues.map(({ id, inBaseline, clefRuns, receipts }) => {
                        const source = trial.sources.find((issue) => issue.id === id);
                        if (!source) return null;
                        return (
                          <li key={id}>
                            <a href={source.url}>{id.replace("issue-", "#")} {source.title}</a>
                            <small>{inBaseline ? "In the baseline top three" : "Outside the baseline top three"} · In {clefRuns} of 4 Clef shortlists</small>
                            {receipts.map(({ title, url, stage }) => (
                              <span key={url}>
                                <a href={url}>{title}</a>{" · "}
                                <small>{stage === "verified" ? "Live verification recorded" : "Deployment recorded"}</small>
                              </span>
                            ))}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
          <p>These are recorded deployments. Owner-rated accuracy and the effect of the rankings remain unknown.{" "}
            <a href={repeatability.url}>Read the linked release evidence</a></p>
        </>
      )}
      <p>{trial.sources.length - gaps.length} of {trial.sources.length} issue inputs were confirmed to match the trial.</p>
      {gaps.length > 0 && (
        <ul className="priorities-source-list">
          {gaps.map(({ id, title, url, state }) => (
            <li key={id}><a href={url}>{title}</a><small>{prioritySourceLabels[state]}</small></li>
          ))}
        </ul>
      )}
      {trial.ageStatus === "expired" && <p>The trial is outside the current evaluation window.</p>}
      {trial.ageStatus === "invalid-date" && <p>The trial date could not be confirmed.</p>}
      <a href={trial.url}>Read the public trial receipt</a>
    </details>
  );
}

function observationWindow(hours: number | null) {
  return hours === null ? "no pending window" : `the ${hours}-hour window`;
}

export function ComposerPriorityPanel({
  openDecision,
  search,
}: {
  openDecision: () => void;
  search: string;
}) {
  const { data, error, retry } = useComposerPriorities<ComposerPrioritiesResponse>(false);
  const comparison = data?.evaluation.comparison;
  const evidence = data?.recommendationEvidence;
  const baseline = evidence?.baseline;
  const reversedBaseline = comparison
    ? comparePriorityOrders(comparison.baseline, comparison.reorderedClef)
    : null;
  useEffect(() => {
    if (!data) return;
    const section = window.location.hash.slice(1);
    if (section === "priorities-project-issues" || section === "priorities-evidence") {
      const heading = document.getElementById(section);
      heading?.scrollIntoView();
      if (section === "priorities-project-issues") heading?.focus({ preventScroll: true });
    }
  }, [data]);

  return (
    <div className="composer-priorities">
      <header>
        <h2 tabIndex={-1} data-decision-heading>
          Composer priorities
        </h2>
        <p>See what App Composer is working on and what could come next.</p>
        <Explain>
          <p>Your pinned focus is the work you chose. The ranking suggests what deserves attention next. Open an issue to see the work and the evidence behind its place in the list.</p>
        </Explain>
      </header>
      {!data && !error && (
        <p role="status" data-skeleton="rows">Reading GitHub, Share and Decisions…</p>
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
                  : ownerFocusStatus(data.owner)}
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
              {data.evaluation.rubricChanged && (
                <p className="priorities-meta">
                  The ranking uses an earlier rubric. A new Clef assessment is
                  needed before its ranking can guide focus.
                </p>
              )}
              {data.evaluation.ageStatus === "expired" && (
                <p className="priorities-meta">The Clef evaluation has expired.</p>
              )}
              {data.evaluation.ageStatus === "invalid-date" && (
                <p className="priorities-meta">The evaluation date cannot be confirmed against the current time.</p>
              )}
              {evidence && <PrioritySourceGaps candidates={data.candidates} gaps={evidence.sourceGaps} />}
              {evidence?.clefEligibility === "no-shared-first" && (
                <p className="priorities-meta">Clef’s two runs have no shared first choice.</p>
              )}
              {evidence?.clefEligibility === "first-blocked" && (
                <p className="priorities-meta">Clef’s shared first choice is blocked on GitHub.</p>
              )}
              {data.recommendationMethod === "clef" &&
                data.recommendation?.assessment && (
                  <p>{data.recommendation.assessment.rationale}</p>
                )}
              {data.recommendationMethod === "baseline" && baseline && (
                <p className="priorities-meta">
                  {baseline.explicit ? `GitHub title priority P${baseline.tier}` : `No title priority. The baseline uses P${baseline.tier}`}
                  {" · "}{baseline.compared} open, unblocked {baseline.compared === 1 ? "issue" : "issues"} compared in the shortlist.
                  {" "}Issue number breaks ties.
                </p>
              )}
              {!data.recommendation && (
                <p className="priorities-meta">No open, unblocked issue was confirmed in the shortlist.</p>
              )}
              {data.owner.directionRevision && data.owner.directionSavedAt && (
                <p className="priorities-meta">
                  <a href={decisionResponseUrl(priorityDecisionId, data.owner.directionRevision)}>Direction recorded in revision {data.owner.directionRevision}</a>
                  {" · "}<time dateTime={data.owner.directionSavedAt}>{date(data.owner.directionSavedAt)}</time>
                </p>
              )}
              {data.owner.savedAt && data.owner.revision !== data.owner.directionRevision && (
                <p className="priorities-meta">
                  <a href={decisionResponseUrl(priorityDecisionId, data.owner.revision)}>Latest response, revision {data.owner.revision}</a>
                  {" · "}<time dateTime={data.owner.savedAt}>{date(data.owner.savedAt)}</time>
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
          <ProjectIssues sources={data.portfolio} search={search} openDecision={openDecision} />
          <section aria-labelledby="priorities-evidence">
            <h3 id="priorities-evidence">Project understanding</h3>
            <p>
              {data.mission}{" "}
              <a href={commandCentreUrl(composerProjectRepository, "understanding")}>Open the project understanding in Command centre</a>
            </p>
            {data.servingBuild && (
              <p className="priorities-meta">
                This view was served by{" "}
                <a href={data.servingBuild.sourceUrl}><code>{data.servingBuild.revision.slice(0, 12)}</code></a>.
                {" "}<a href={data.servingBuild.identityUrl}>Compare with production</a>
                {" · "}<a href={data.servingBuild.evidenceUrl}>Release receipts</a>
              </p>
            )}
            <details>
              <summary id="priorities-film-evidence">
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
                  {data.experiment.assessmentEvidence?.observationsChanged && (
                    <p>The collected observations differ from those used in Clef’s saved ranking.</p>
                  )}
                  {data.experiment.assessmentEvidence?.windowChanged && (
                    <p>
                      The next follow-up changed from {observationWindow(data.experiment.assessmentEvidence.savedWindowHours)} in the saved ranking
                      to {observationWindow(data.experiment.assessmentEvidence.currentWindowHours)} now.
                    </p>
                  )}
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
            {data.evaluation.publicIssueTrial && <PublicIssueTrial trial={data.evaluation.publicIssueTrial} />}
            <details>
              <summary>How was the mixed ranking assessed?</summary>
              <p>
                {data.evaluation.model} · {data.evaluation.rubricVersion} ·{" "}
                {date(data.evaluation.evaluatedAt)}
              </p>
              {data.evaluation.rubricChanged && (
                <p>Current rubric {data.evaluation.configuredRubricVersion}</p>
              )}
              <p>{data.evaluation.rubric}</p>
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
              {comparison && reversedBaseline && (
                <p>
                  Against the GitHub baseline, the original run agreed on{" "}
                  {comparison.pairwiseAgreement.matched} of {comparison.pairwiseAgreement.compared}{" "}
                  pairs and shared {comparison.top3Agreement} of the baseline’s top three.
                  The reversed run agreed on {reversedBaseline.pairwiseAgreement.matched} of{" "}
                  {reversedBaseline.pairwiseAgreement.compared} pairs and shared{" "}
                  {reversedBaseline.top3Agreement} of the baseline’s top three.
                </p>
              )}
              <PriorityRankTable candidates={data.candidates} />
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
