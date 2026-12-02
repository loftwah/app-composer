import { useEffect, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import type {
  ComposerPriorities,
  ComposerPriorityStatus,
} from "../lib/composer-priorities.ts";

const endpoint = "/_emdash/api/plugins/composer-decisions/priorities";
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

function CandidateDetail({ item }: { item: Candidate }) {
  const { assessment } = item;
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
          <section aria-labelledby="priorities-evidence">
            <h3 id="priorities-evidence">Project understanding</h3>
            <p>
              {data.mission}{" "}
              <a href={data.missionUrl}>Read the product direction</a>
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
                of their top three. Owner ranking accuracy remains unmeasured.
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
