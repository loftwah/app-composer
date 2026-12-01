import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { useBlocker, useLocation, useRouter } from "@tanstack/react-router";
import type { PluginAdminExports } from "emdash";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  adminDecisions,
  decisionPreview,
  designCaptureUrl,
  decisionImageTypes,
  decisionImageUrl,
  decisionMediaUrl,
  decisionPriorityFactors,
  decisionReactionLabels,
  maxDecisionImageBytes,
  specialDecisionChoices,
  type Decision,
  type DecisionReaction,
  type DecisionDetail,
  type DecisionResponse,
  type DecisionSummary,
} from "../lib/portfolio-decision-contract";
import {
  DecisionResearch,
  researchViews,
  type ResearchView,
} from "./decisions-research";
import type {
  researchInput,
  ResearchReply,
} from "../lib/decision-research-contract";
import type { z } from "zod";
import OwnerFeedback, { DecisionAgentOutcomes } from "../components/OwnerFeedback";
import { DecisionResponseContent } from "./decision-response-content";
import { DecisionAuthor } from "./decision-author";
import "./decisions-admin.css";

class StaleDecisionResponse extends Error {}
class StaleDecisionRecommendation extends Error {}

function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.onerror = () =>
      reject(new Error("The image could not be read. Choose it again."));
    reader.readAsDataURL(file);
  });
}

const overview = "overview";
const authoring = "new";
const isResearchView = (value: string | null): value is ResearchView =>
  researchViews.some((view) => view === value);
function questionLocation(id: string) {
  const query = new URLSearchParams(
    id === overview || id === authoring || isResearchView(id)
      ? { view: id }
      : { id },
  );
  return `${adminDecisions}?${query}`;
}
const endpoint = "/_emdash/api/plugins/composer-decisions/";
const percent = new Intl.NumberFormat("en-AU", {
  style: "percent",
  maximumFractionDigits: 1,
});
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";

async function call<T>(
  route: "read" | "record" | "research" | "artwork" | "add",
  payload: object,
  signal?: AbortSignal,
) {
  const result = await apiFetch(endpoint + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
    cache: "no-store",
  });
  if (route === "record" && result.status === 409) {
    const body = (await result
      .clone()
      .json()
      .catch(() => null)) as { error?: { code?: string } } | null;
    if (body?.error?.code === "STALE_RECOMMENDATION")
      throw new StaleDecisionRecommendation(
        "This suggestion changed. Reload the question or choose your own answer.",
      );
    if (body?.error?.code === "STALE_RESPONSE")
      throw new StaleDecisionResponse("A newer response exists.");
  }
  return parseApiResponse<T>(
    result,
    "The decision could not be loaded or saved.",
  );
}

const loadResearch = (
  input: z.infer<typeof researchInput>,
  signal: AbortSignal,
) => call<ResearchReply>("research", input, signal);
const startArtwork = async (assetId: string, revision: string) =>
  (await call<{ decision: { id: string } }>("artwork", { assetId, revision }))
    .decision.id;

function DesignComparison({ decision }: { decision: Decision }) {
  const alternatives = decision.options.filter(
    (option) => option.id !== decision.baseline,
  );
  const baseline = decision.options.find(
    (option) => option.id === decision.baseline,
  );
  const recommended = alternatives.find(
    (option) => option.id === decision.recommendation?.choice,
  );
  const [candidateId, setCandidateId] = useState(
    recommended?.id ?? alternatives[0]?.id,
  );
  const candidate = alternatives.find((option) => option.id === candidateId);
  if (!baseline?.capture || !candidate?.capture) return null;

  return (
    <section
      className="decision-comparison"
      aria-labelledby="decision-comparison-title"
    >
      <h3 id="decision-comparison-title">Compare designs</h3>
      <label className="decision-comparison-picker">
        Alternative
        <select
          value={candidateId}
          onChange={(event) => setCandidateId(event.currentTarget.value)}
        >
          {alternatives.map((option) => (
            <option key={option.id} value={option.id}>
              {option.title}
            </option>
          ))}
        </select>
      </label>
      <div className="decision-comparison-pair">
        {[baseline, candidate].map((option) => {
          if (!option.capture) return null;
          const url = designCaptureUrl(option.capture.digest);
          return (
            <figure key={option.id}>
              <figcaption>
                <strong>{option.title}</strong>
                <span>{option.pitch}</span>
              </figcaption>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${option.title} capture at full size (new tab)`}
              >
                <img src={url} alt={option.capture.alt} />
              </a>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

const readinessLabels = {
  ready: "Ready for your decision",
  unassessed: "Unranked brief",
  "needs-evidence": "Needs evidence",
  "needs-reframing": "Needs reframing",
  "already-answered": "Direction available",
  superseded: "Earlier question",
  deferred: "Deferred",
};
const meaningLabels = {
  "supports-choice": "Supports the selected direction",
  "rejects-premise": "Question or choices need work",
  mixed: "Keep parts and reframe the question",
  unclear: "Meaning needs a closer read",
  deferred: "Owner deferred the question",
  delegated: "Owner delegated the question",
};

// Eligibility comes from the latest index. The session order is for progress
// and revisiting answers, and can still contain answered or deferred questions.
type ReviewQueue = {
  interview?: string;
  readiness: "ready" | "unassessed";
};

function nextReview(entries: DecisionSummary[], current: string, queue: ReviewQueue, skip: boolean) {
  const position = entries.findIndex(entry => entry.id === current);
  const order = skip && position >= 0
    ? [...entries.slice(position + 1), ...entries.slice(0, position)]
    : entries;
  return order.find(entry => {
    if (entry.id === current || entry.archived || entry.status !== "open") return false;
    if (queue.interview) return entry.interview === queue.interview;
    return !entry.interview && entry.nextActor === "owner" && entry.readiness === queue.readiness;
  })?.id;
}

function QuestionIndex({
  decisions,
  onGo,
}: {
  decisions: DecisionSummary[];
  onGo: (id: string) => void;
}) {
  const ready = decisions.filter((entry) => entry.readiness === "ready");
  const unassessed = decisions.filter((entry) => entry.readiness === "unassessed");
  const agent = decisions.filter((entry) => entry.nextActor === "agent");
  const deferred = decisions.filter((entry) => entry.readiness === "deferred");
  const earlier = decisions.filter((entry) => entry.readiness === "superseded");
  const next = ready[0];

  function list(entries: DecisionSummary[]) {
    return (
      <ul>
        {entries.map((entry) => (
          <li key={entry.id}>
            <button type="button" onClick={() => onGo(entry.id)}>
              <span className="decision-index-question">
                <small>{entry.project}</small>
                <span>{entry.question}</span>
              </span>
              <small data-status={entry.status}>
                {entry.priority
                  ? `${entry.priority.score}/100`
                  : readinessLabels[entry.readiness]}
              </small>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className="decision-index" aria-labelledby="decision-index-title">
      <div className="decision-index-heading">
        <h2 id="decision-index-title" tabIndex={-1} data-decision-heading>
          Review questions
        </h2>
        {next && (
          <button
            type="button"
            className="decision-primary"
            onClick={() => onGo(next.id)}
          >
            Start with the highest priority
          </button>
        )}
      </div>
      {ready.length ? (
        <>
          <h3>Ready for your decision</h3>
          {list(ready)}
        </>
      ) : unassessed.length ? null : (
        <p>
          No questions are ready for your decision. Agent work and saved
          responses are below.
        </p>
      )}
      {unassessed.length > 0 && (
        <>
          <h3>New briefs</h3>
          {list(unassessed)}
        </>
      )}
      {[
        { label: "Agent follow-up", entries: agent },
        { label: "Deferred", entries: deferred },
        { label: "Earlier questions", entries: earlier },
      ]
        .filter(({ entries }) => entries.length > 0)
        .map(({ label, entries }) => (
          <details
            className="decision-evidence decision-index-group"
            key={label}
          >
            <summary>
              {label} ({entries.length})
            </summary>
            {list(entries)}
          </details>
        ))}
    </section>
  );
}

function ReviewContext({
  review,
  interpretation,
}: Pick<DecisionDetail, "review" | "interpretation">) {
  const { priority, nextActor, source } = review;
  const next =
    nextActor === "owner"
      ? "Your decision"
      : nextActor === "agent"
        ? "Agent follow-up"
        : null;
  return (
    <details className="decision-evidence decision-review-context">
      <summary>
        {interpretation
          ? "How the saved response reads"
          : priority
            ? `Why this ranks here · ${priority.score}/100`
            : readinessLabels[review.readiness]}
      </summary>
      <div className="decision-evidence-inner">
        {next && (
          <p>
            <strong>{next}</strong>
          </p>
        )}
        {interpretation && (
          <>
            <p>
              {meaningLabels[interpretation.kind]} · response revision{" "}
              {interpretation.responseRevision}
            </p>
            <p>Assessment: {interpretation.confidence}</p>
            {interpretation.reason !== review.reason && (
              <p>{interpretation.reason}</p>
            )}
            {[
              { label: "Accepted parts", values: interpretation.accepted },
              { label: "Rejected parts", values: interpretation.rejected },
              {
                label: "Unresolved context",
                values: interpretation.unresolved,
              },
            ]
              .filter(({ values }) => values.length > 0)
              .map(({ label, values }) => (
                <div key={label}>
                  <p>
                    <strong>{label}</strong>
                  </p>
                  <ul>
                    {values.map((value, index) => (
                      <li key={index}>{value}</li>
                    ))}
                  </ul>
                </div>
              ))}
          </>
        )}
        <p>{review.reason}</p>
        {source && <a href={source.url}>{source.label}</a>}
        {priority && (
          <>
            <p>
              Provisional priority policy. Factors run from 0 (no evidence of
              contribution) to 4 (strong evidence).
            </p>
            <dl>
              {Object.entries(decisionPriorityFactors).map(
                ([key, { label, weight }]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>
                      {
                        priority.factors[
                          key as keyof typeof decisionPriorityFactors
                        ]
                      }
                      /4 · {weight}% weight
                    </dd>
                  </div>
                ),
              )}
            </dl>
            <p>
              Effort tiebreakers · owner {priority.ownerEffort}/4 ·
              implementation {priority.implementationEffort}/4
            </p>
            <a href={priority.source.url}>{priority.source.label}</a>
          </>
        )}
      </div>
    </details>
  );
}

function DecisionForm({
  detail,
  position,
  previous,
  next,
  onSave,
  onAdvance,
  onGo,
  backTo,
}: {
  detail: DecisionDetail;
  position: number;
  previous?: string;
  next?: string;
  onSave: (response: DecisionResponse, announce?: boolean) => void;
  onAdvance: (skip: boolean) => void;
  onGo: (id: string) => void;
  backTo: string;
}) {
  const { decision, response } = detail;
  const [selected, setSelected] = useState(response?.selected ?? []);
  const [note, setNote] = useState(response?.note ?? "");
  const [reaction, setReaction] = useState(response?.reaction ?? null);
  const [media, setMedia] = useState(response?.media ?? []);
  const [image, setImage] = useState<File | null | undefined>();
  const [history, setHistory] = useState(detail.earlier);
  const [moreHistory, setMoreHistory] = useState(detail.historyHasMore);
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [staleSuggestion, setStaleSuggestion] = useState("");
  const [conflict, setConflict] = useState<DecisionResponse>();
  const moving = useRef(false);
  const choiceGroup = useRef<HTMLFieldSetElement>(null);
  const { maxSelections, options, recommendation, recommendationReview } =
    decision;
  const single = maxSelections === 1;
  const special = specialDecisionChoices(decision);
  const mediaLinks = media.map((entry) => entry.trim()).filter(Boolean);
  const savedImage = image === undefined ? response?.image : null;
  const isDirty =
    note.trim() !== (response?.note ?? "") ||
    reaction !== (response?.reaction ?? null) ||
    JSON.stringify(mediaLinks) !== JSON.stringify(response?.media ?? []) ||
    image !== undefined ||
    selected.length !== (response?.selected.length ?? 0) ||
    selected.some((id) => !response?.selected.includes(id));
  const empty =
    !selected.length &&
    !note.trim() &&
    !reaction &&
    !mediaLinks.length &&
    !image &&
    !savedImage;
  const preferred = options.find(
    (option) => option.id === recommendation?.choice,
  );

  useBlocker({
    disabled: !isDirty && !pending,
    enableBeforeUnload: isDirty || pending,
    shouldBlockFn: () =>
      moving.current ||
      pending ||
      (isDirty &&
        !window.confirm(
          "Leave this question and discard your unsaved changes?",
        )),
  });

  async function move(id: string | null, suggestedChoice?: string) {
    if (moving.current || pending) return;
    if (!suggestedChoice && isDirty && empty) {
      setError("Choose an answer or leave feedback, or select Undo changes.");
      return;
    }
    if (mediaLinks.some((url) => !decisionMediaUrl.safeParse(url).success)) {
      setError(
        "Use HTTPS links without credentials. Check the media links and try again.",
      );
      return;
    }
    moving.current = true;
    setError("");
    setPending(true);
    try {
      if (isDirty || suggestedChoice) {
        const saved = await call<{ response: DecisionResponse }>("record", {
          id: decision.id,
          briefRevision: detail.briefRevision,
          selected: suggestedChoice ? [suggestedChoice] : selected,
          ...(suggestedChoice
            ? { recommendationToken: recommendationReview?.token }
            : {}),
          note,
          reaction,
          media: mediaLinks,
          ...(image === undefined
            ? {}
            : {
                image: image
                  ? {
                      name: image.name,
                      type: image.type,
                      data: await readImage(image),
                    }
                  : null,
              }),
          revision: response?.revision ?? 0,
        });
        onSave(saved.response);
        restore(saved.response);
        setConflict(undefined);
      }
      if (id === null) onAdvance(!isDirty && !suggestedChoice);
      else onGo(id);
    } catch (failure) {
      if (failure instanceof StaleDecisionRecommendation) {
        setStaleSuggestion(failure.message);
      } else if (failure instanceof StaleDecisionResponse) {
        try {
          const latest = await call<DecisionDetail>("read", {
            id: decision.id,
          });
          if (latest.response) {
            const saved = latest.response;
            if (reaction === (response?.reaction ?? null))
              setReaction(saved.reaction);
            if (
              JSON.stringify(mediaLinks) ===
              JSON.stringify(response?.media ?? [])
            )
              setMedia(saved.media);
            if (note.trim() === (response?.note ?? "")) setNote(saved.note);
            if (suggestedChoice) setSelected([suggestedChoice]);
            else if (
              selected.length === (response?.selected.length ?? 0) &&
              selected.every((id) => response?.selected.includes(id))
            )
              setSelected(saved.selected);
            setHistory(latest.earlier);
            setMoreHistory(latest.historyHasMore);
            setConflict(saved);
            onSave(saved, false);
          }
        } catch (refreshFailure) {
          setError(`Your draft is still here. ${errorMessage(refreshFailure)}`);
        }
      } else {
        setError(errorMessage(failure));
      }
    } finally {
      moving.current = false;
      setPending(false);
    }
  }

  function restore(saved?: DecisionResponse | null) {
    setSelected(saved?.selected ?? []);
    setNote(saved?.note ?? "");
    setReaction(saved?.reaction ?? null);
    setMedia(saved?.media ?? []);
    setImage(undefined);
    setConflict(undefined);
    setError("");
  }

  function setChoice(id: string, checked: boolean) {
    setError("");
    setSelected((current) => {
      if (single || special.some((option) => option.id === id))
        return checked ? [id] : [];
      const ordinary = current.filter(
        (value) => !special.some((option) => option.id === value),
      );
      return checked
        ? [...ordinary, id]
        : ordinary.filter((value) => value !== id);
    });
  }

  async function loadEarlier() {
    const oldest = history.at(-1);
    if (!oldest || historyLoading) return;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const page = await call<{
        revisions: DecisionResponse[];
        hasMore: boolean;
      }>("read", { id: decision.id, beforeRevision: oldest.revision });
      setHistory([...history, ...page.revisions]);
      setMoreHistory(page.hasMore);
    } catch (error) {
      setHistoryError(errorMessage(error));
    } finally {
      setHistoryLoading(false);
    }
  }

  const backLabel =
    backTo === "intel"
      ? "Intelligence"
      : backTo === "share"
        ? "Share index"
        : backTo === "projects"
          ? "Projects"
          : "Question list";
  const primaryLabel = pending
    ? "Saving…"
    : isDirty && !empty
      ? next
        ? "Save & next"
        : "Save & review"
      : next
        ? response
          ? "Next question"
          : "Skip for now"
        : "Review questions";

  return (
    <article className="decision-question">
      <div className="decision-question-meta">
        <span>{decision.project}</span>
        {decision.category && <span>{decision.category}</span>}
        {decision.archived && <span>Earlier question</span>}
        {response && (
          <span data-status={response.selected.length ? "selected" : "context"}>
            Response saved
          </span>
        )}
      </div>
      <h2 tabIndex={-1} data-decision-heading>
        {decision.question}
      </h2>
      {decision.baseline && (
        <>
          <p className="decision-context">{decision.context}</p>
          <DesignComparison key={detail.briefRevision} decision={decision} />
        </>
      )}
      <DecisionAgentOutcomes key={detail.briefRevision} id={decision.id} revision={detail.briefRevision} />
      <OwnerFeedback
        key={`${decision.id}:${detail.briefRevision}`}
        target={{ type: "decision", id: decision.id, revision: detail.briefRevision }}
        label="Give feedback on this question"
      />
      {(decision.id === "owner-feedback-next" || decision.id === "composer-feedback-entry") && (
        <p>
          Feedback is available at the artwork, film playhead, question and Composer page.
          {" "}<a href="/_emdash/admin/plugins/composer-stacks/enquiries#owner-feedback">Open owner feedback in Inbox</a>.
          {" "}Attempt delivered. Awaiting owner review.
        </p>
      )}
      <ReviewContext
        review={detail.review}
        interpretation={detail.interpretation}
      />
      {recommendation && preferred && (
        <section className="decision-suggestion" aria-label="Suggested answer">
          <p className="decision-suggestion-title">
            {recommendation.method === "clef"
              ? "Clef suggests"
              : "Suggested answer"}{" "}
            · <strong>{preferred.title}</strong>
          </p>
          {preferred.pitch && <p>{preferred.pitch}</p>}
          {recommendationReview && (
            <p className="decision-suggestion-date">
              Evidence reviewed{" "}
              <time dateTime={recommendationReview.evaluatedAt}>
                {new Date(recommendationReview.evaluatedAt).toLocaleDateString(
                  "en-AU",
                  { dateStyle: "medium" },
                )}
              </time>
            </p>
          )}
          {staleSuggestion && <p role="alert">{staleSuggestion}</p>}
          {recommendationReview?.token &&
            !staleSuggestion &&
            !response &&
            !decision.archived &&
            selected.length === 0 && (
              <div className="decision-suggestion-actions">
                <button
                  type="button"
                  className="decision-primary"
                  disabled={pending}
                  onClick={() => void move(null, preferred.id)}
                >
                  {pending
                    ? "Saving…"
                    : next
                      ? "Use suggestion & next"
                      : "Use suggestion"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    choiceGroup.current?.querySelector("input")?.focus()
                  }
                >
                  Choose my answer
                </button>
              </div>
            )}
          {recommendation && preferred && (
            <details className="decision-recommendation-evidence">
              <summary>Reasoning, trade-offs and sources</summary>
              <div className="decision-evidence-inner">
                <p>{recommendation.basis}</p>
                <p>
                  {percent.format(recommendation.confidence)} reported
                  confidence
                </p>
                <dl>
                  {options.map((option) => (
                    <div key={option.id}>
                      <dt>
                        {option.title}{" "}
                        {option.weight !== undefined && (
                          <small>
                            · {percent.format(option.weight)} option weight
                          </small>
                        )}
                      </dt>
                      {option.outcome && (
                        <dd>
                          <strong>Expected outcome</strong> {option.outcome}
                        </dd>
                      )}
                      {option.pro && (
                        <dd>
                          <strong>Pro</strong> {option.pro}
                        </dd>
                      )}
                      {option.con && (
                        <dd>
                          <strong>Con</strong> {option.con}
                        </dd>
                      )}
                    </div>
                  ))}
                </dl>
                <ul>
                  {decision.sources.map((source, index) => (
                    <li key={`${source.url}-${index}`}>
                      <a href={source.url} target="_blank" rel="noreferrer">
                        {source.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          )}
        </section>
      )}
      {!recommendation && recommendationReview && (
        <p className="decision-suggestion decision-suggestion-open">
          {recommendationReview.status === "stale"
            ? "The earlier recommendation needs a fresh check."
            : recommendationReview.status === "owner-judgement"
              ? "This one needs your judgement."
              : "Clef found too little evidence to recommend an answer."}
        </p>
      )}
      {!decision.baseline && <p className="decision-context">{decision.context}</p>}
      {detail.previousBrief && (
        <details className="decision-evidence">
          <summary>Feedback from the earlier question</summary>
          <div className="decision-evidence-inner">
            <a href={detail.previousBrief.url}>
              {detail.previousBrief.question}
            </a>
            {detail.previousBrief.response ? (
              <DecisionResponseContent
                decision={detail.previousBrief.decision}
                response={detail.previousBrief.response}
              />
            ) : (
              <p>No feedback saved on the earlier question.</p>
            )}
          </div>
        </details>
      )}
      {detail.followUps.length > 0 && (
        <ul className="decision-media-links" aria-label="Follow-up questions">
          {detail.followUps.map((brief) => (
            <li key={brief.id}>
              <a href={brief.url}>Follow-up · {brief.question}</a>
            </li>
          ))}
        </ul>
      )}
      {decision.interview === "artwork" && (
        <p className="decision-context">
          <a href={decision.sources[0]?.url} target="_blank" rel="noreferrer">
            Open the original artwork
          </a>
        </p>
      )}
      <form
        onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
          event.preventDefault();
          void move(null);
        }}
      >
        <fieldset disabled={pending} ref={choiceGroup}>
          <legend>
            {single ? "Choose one" : `Choose up to ${maxSelections}`}
          </legend>
          <ol className="decision-options">
            {options.map((option) => {
              const checked = selected.includes(option.id);
              return (
                <li
                  key={option.id}
                  className="decision-option"
                  data-selected={checked || undefined}
                >
                  <label className="decision-choice">
                    <input
                      type={single ? "radio" : "checkbox"}
                      name={single ? `option-${decision.id}` : undefined}
                      checked={checked}
                      disabled={
                        !single &&
                        !checked &&
                        selected.length >= maxSelections &&
                        !special.some((choice) => selected.includes(choice.id))
                      }
                      aria-label={option.title}
                      onChange={(event) =>
                        setChoice(option.id, event.currentTarget.checked)
                      }
                    />
                    <span>
                      <strong>{option.title}</strong>
                      {option.pitch && <small>{option.pitch}</small>}
                    </span>
                  </label>
                  {option.preview && (
                    <a
                      className="decision-artwork"
                      href={decisionPreview(option.preview)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${option.title} poster at full size`}
                    >
                      <img
                        src={decisionPreview(option.preview)}
                        alt={option.title}
                        width="1200"
                        height="630"
                      />
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="decision-special-choices">
            {special.map((option) => (
              <label key={option.id} className="decision-choice">
                <input
                  type={single ? "radio" : "checkbox"}
                  name={single ? `option-${decision.id}` : undefined}
                  checked={selected.includes(option.id)}
                  onChange={(event) =>
                    setChoice(option.id, event.currentTarget.checked)
                  }
                />
                <span>{option.title}</span>
              </label>
            ))}
          </div>
          <div className="decision-choice-tools">
            {selected.length > 0 && (
              <button type="button" onClick={() => setSelected([])}>
                Clear choices
              </button>
            )}
            {isDirty && (
              <button type="button" onClick={() => restore(response)}>
                Undo changes
              </button>
            )}
          </div>
          {!recommendation &&
            decision.interview !== "artwork" &&
            decision.sources.length > 0 && (
              <details className="decision-evidence">
                <summary>Sources and examples</summary>
                <ul className="decision-evidence-inner">
                  {decision.sources.map((source) => (
                    <li key={source.url}>
                      <a href={source.url} target="_blank" rel="noreferrer">
                        {source.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          <fieldset className="decision-reaction">
            <legend>How was this question?</legend>
            {Object.entries(decisionReactionLabels).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={reaction === value}
                onClick={() =>
                  setReaction(
                    reaction === value ? null : (value as DecisionReaction),
                  )
                }
              >
                {label}
              </button>
            ))}
          </fieldset>
          <div className="decision-note">
            <label htmlFor="decision-note">
              Thoughts or feelings <span>Optional</span>
            </label>
            <textarea
              id="decision-note"
              value={note}
              maxLength={4000}
              rows={3}
              onChange={(event) => {
                setNote(event.currentTarget.value);
                setError("");
              }}
            />
            <p>
              You can leave feedback without picking an answer. It stays in your
              private decision history.
            </p>
          </div>
          <details className="decision-evidence">
            <summary>
              Attach media
              {(savedImage || image || mediaLinks.length > 0) && (
                <>
                  {" "}
                  · {Number(Boolean(savedImage || image)) +
                    mediaLinks.length}{" "}
                  added
                </>
              )}
            </summary>
            <div className="decision-attachments">
              <label htmlFor="decision-image">Image or screenshot</label>
              <input
                id="decision-image"
                type="file"
                accept={decisionImageTypes.join(",")}
                aria-describedby="decision-image-hint"
                onChange={(event) => {
                  const input = event.currentTarget;
                  const file = input.files?.[0];
                  input.value = "";
                  if (!file) return;
                  if (
                    file.size > maxDecisionImageBytes ||
                    !decisionImageTypes.some((type) => type === file.type)
                  ) {
                    setError("Choose a PNG, JPEG or WebP image up to 512 KB.");
                    return;
                  }
                  setImage(file);
                  setError("");
                }}
              />
              <p id="decision-image-hint">
                PNG, JPEG or WebP up to 512 KB. Use a link for audio, video or
                larger files.
              </p>
              {(image || savedImage) && (
                <p>
                  {image?.name ??
                    (savedImage && (
                      <a
                        href={decisionImageUrl(
                          decision.id,
                          savedImage.revision,
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {savedImage.name}
                      </a>
                    ))}{" "}
                  <button
                    type="button"
                    onClick={() => setImage(response?.image ? null : undefined)}
                  >
                    Remove from this response
                  </button>
                </p>
              )}
              {media.map((url, index) => (
                <div className="decision-attachment-row" key={index}>
                  <label>
                    Media link {index + 1}
                    <input
                      type="url"
                      value={url}
                      maxLength={2048}
                      onChange={(event) => {
                        const value = event.currentTarget.value;
                        setMedia(
                          media.map((entry, offset) =>
                            index === offset ? value : entry,
                          ),
                        );
                        setError("");
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove media link ${index + 1}`}
                    onClick={() =>
                      setMedia(media.filter((_, offset) => index !== offset))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              {media.length < 4 && (
                <button type="button" onClick={() => setMedia([...media, ""])}>
                  Add a media link
                </button>
              )}
            </div>
          </details>
        </fieldset>
        {conflict && (
          <div className="decision-conflict" role="status">
            <p>
              <strong>A newer response was saved.</strong> Your draft is still
              in the form.
            </p>
            <DecisionResponseContent decision={decision} response={conflict} />
            <button type="button" onClick={() => restore(conflict)}>
              Use saved response
            </button>
          </div>
        )}
        {error && (
          <p className="decision-error" role="alert">
            {error}
          </p>
        )}
        <div className="decision-actions">
          <button
            type="button"
            disabled={!previous || pending}
            onClick={() => previous && void move(previous)}
          >
            Back
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => void move(backTo)}
          >
            {backLabel}
          </button>
          <button
            type="submit"
            className="decision-primary"
            disabled={pending}
            aria-label={
              position
                ? `${primaryLabel} from question ${position}`
                : primaryLabel
            }
          >
            {primaryLabel}
          </button>
        </div>
      </form>
      {history.length > 0 && (
        <details className="decision-evidence">
          <summary>Earlier responses for this question</summary>
          <ol className="decision-history">
            {history.map((entry) => (
              <li key={entry.revision}>
                <time dateTime={entry.savedAt}>
                  {new Date(entry.savedAt).toLocaleString("en-AU")}
                </time>
                <DecisionResponseContent decision={decision} response={entry} />
              </li>
            ))}
          </ol>
          {moreHistory && (
            <button
              type="button"
              disabled={historyLoading}
              onClick={() => void loadEarlier()}
            >
              {historyLoading ? "Loading…" : "Load earlier responses"}
            </button>
          )}
          {historyError && <p role="alert">{historyError}</p>}
        </details>
      )}
    </article>
  );
}

function DecisionsPage() {
  const search = useLocation({ select: (location) => location.searchStr });
  const params = new URLSearchParams(search);
  const view = params.get("view");
  const research = isResearchView(view) ? view : null;
  const adding = view === authoring;
  const requested =
    research ?? (view === overview || adding ? view : params.get("id"));
  const router = useRouter();
  const [decisions, setDecisions] = useState<DecisionSummary[]>([]);
  const [sessionOrder, setSessionOrder] = useState({ ready: [] as string[], unassessed: [] as string[] });
  const reviewStarted = useRef(false);
  const advancing = useRef<{ from: string; queue: ReviewQueue; skip: boolean; target: string; fallback: string } | null>(null);
  const [detail, setDetail] = useState<DecisionDetail>();
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("");
  const content = useRef<HTMLElement>(null);
  const focusNext = useRef(false);

  function go(id: string, ignoreBlocker = true) {
    focusNext.current = true;
    router.history.push(questionLocation(id), undefined, { ignoreBlocker });
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setLoadError("");
    if (research) {
      setDetail(undefined);
      setLoading(false);
      return () => controller.abort();
    }
    async function load() {
      const index = await call<{ decisions: DecisionSummary[] }>(
        "read",
        {},
        signal,
      );
      if (signal.aborted) return;
      setDecisions(index.decisions);
      const ready = index.decisions.filter(
        (entry) => !entry.interview && entry.readiness === "ready",
      );
      const unassessed = index.decisions.filter(entry => !entry.interview && entry.readiness === "unassessed");
      const reset = !reviewStarted.current || requested === overview;
      reviewStarted.current = true;
      setSessionOrder(previous => {
        const retain = (ids: string[], entries: DecisionSummary[]) =>
          [...new Set([...(reset ? [] : ids), ...entries.map(entry => entry.id)])];
        return { ready: retain(previous.ready, ready), unassessed: retain(previous.unassessed, unassessed) };
      });
      const transition = advancing.current;
      if (transition && requested === transition.target) {
        const next = nextReview(index.decisions, transition.from, transition.queue, transition.skip) ?? transition.fallback;
        advancing.current = null;
        if (next !== requested) {
          router.history.replace(questionLocation(next), undefined, { ignoreBlocker: true });
          return;
        }
      }
      const id = requested ?? ready[0]?.id;
      if (!requested && id) {
        router.history.replace(questionLocation(id), undefined, {
          ignoreBlocker: true,
        });
        return;
      }
      const next =
        id && id !== overview && id !== authoring
          ? await call<DecisionDetail>("read", { id }, signal)
          : undefined;
      if (!signal.aborted) setDetail(next);
    }
    void load()
      .catch((error) => {
        if (!signal.aborted) setLoadError(errorMessage(error));
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [requested, research, attempt, router.history]);

  useEffect(() => {
    if (!loading && focusNext.current) {
      focusNext.current = false;
      content.current
        ?.querySelector<HTMLElement>("[data-decision-heading]")
        ?.focus({ preventScroll: true });
      content.current?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [loading]);

  const interview = detail?.decision.interview;
  const primaryQuestions = decisions.filter((entry) => !entry.interview);
  const queue: ReviewQueue = {
    interview,
    readiness: detail && sessionOrder.unassessed.includes(detail.decision.id) ? "unassessed" : "ready",
  };
  const active = interview
    ? decisions.filter(
        (entry) => !entry.archived && entry.interview === interview,
      )
    : sessionOrder[queue.readiness].flatMap(
        (id) => primaryQuestions.find((entry) => entry.id === id) ?? [],
      );
  const backTo =
    interview === "policy"
      ? "intel"
      : interview === "artwork"
        ? "share"
        : interview
          ? "projects"
          : overview;
  function advance(skip: boolean) {
    if (!detail) return;
    const from = detail.decision.id;
    const target = nextReview(decisions, from, queue, skip) ?? backTo;
    advancing.current = { from, queue, skip, target, fallback: backTo };
    go(target);
  }
  const completed = active.filter((entry) => entry.status !== "open").length;
  const position = detail
    ? active.findIndex((entry) => entry.id === detail.decision.id)
    : -1;
  const earlierResponses = decisions.filter(
    (entry) => entry.archived && entry.status !== "open",
  ).length;

  return (
    <section
      className="portfolio-decisions"
      aria-labelledby="decisions-title"
      ref={content}
    >
      <header className="decision-progress">
        <div>
          <h1 id="decisions-title">Decisions</h1>
          {!research && active.length > 0 && (
            <p>
              {completed} of {active.length} questions reviewed in this queue
            </p>
          )}
          {!research && !adding && !loading && !loadError && (
            <button type="button" onClick={() => go(authoring, false)}>
              New decision
            </button>
          )}
        </div>
        {!research && active.length > 0 && (
          <progress
            aria-label="Questions reviewed"
            value={completed}
            max={active.length}
          />
        )}
      </header>
      <nav className="decision-research-nav" aria-label="Decision sections">
        <button
          type="button"
          aria-current={!research && !interview ? "page" : undefined}
          onClick={() => go(overview, false)}
        >
          Reviews
        </button>
        <button
          type="button"
          aria-current={
            research === "projects" ||
            Boolean(
              interview && interview !== "artwork" && interview !== "policy",
            )
              ? "page"
              : undefined
          }
          onClick={() => go("projects", false)}
        >
          Projects & preferences
        </button>
        <button
          type="button"
          aria-current={
            research === "share" || interview === "artwork" ? "page" : undefined
          }
          onClick={() => go("share", false)}
        >
          Share index
        </button>
        <button
          type="button"
          aria-current={
            research === "intel" || interview === "policy" ? "page" : undefined
          }
          onClick={() => go("intel", false)}
        >
          Intelligence
        </button>
        <button
          type="button"
          aria-current={research === "feedback" ? "page" : undefined}
          onClick={() => go("feedback", false)}
        >
          Saved feedback
        </button>
      </nav>
      {research && (
        <DecisionResearch
          key={search}
          view={research}
          initialSocial={params.get("social")}
          initialKind={params.get("kind")}
          load={loadResearch}
          ask={startArtwork}
          onGo={go}
        />
      )}
      <p className="decision-saved-status" role="status">
        {status}
      </p>
      {!research &&
        !interview &&
        earlierResponses > 0 &&
        requested !== overview && (
          <p className="decision-previous-responses">
            {earlierResponses} earlier{" "}
            {earlierResponses === 1 ? "response" : "responses"} saved. Open the
            question list to review them.
          </p>
        )}
      {!research && (
        <div aria-busy={loading}>
          {loading && <p role="status">Loading question…</p>}
          {!loading && loadError && (
            <div className="decision-error" role="alert">
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
              >
                Retry
              </button>
              <button type="button" onClick={() => void go(overview)}>
                Review questions
              </button>
            </div>
          )}
          {!loading && !loadError && adding && (
            <DecisionAuthor
              close={() => go(overview, false)}
              save={async (input) => {
                const id = `brief-${input.requestId}`;
                const added = await call<{ decision: Decision }>("add", input);
                const saved = await call<DecisionDetail>("read", { id });
                if (
                  saved.decision.id !== id ||
                  JSON.stringify(saved.decision) !==
                    JSON.stringify(added.decision) ||
                  !/^[a-f0-9]{64}$/.test(saved.briefRevision)
                ) {
                  throw new Error("The saved brief could not be verified.");
                }
                setStatus("Private decision saved.");
                go(id);
              }}
            />
          )}
          {!loading && !loadError && !adding && detail && (
            <>
              {position >= 0 && (
                <p className="decision-position">
                  Question {position + 1} of {active.length}
                </p>
              )}
              <DecisionForm
                key={detail.decision.id}
                detail={detail}
                position={position + 1}
                previous={active[position - 1]?.id}
                next={nextReview(decisions, detail.decision.id, queue, false)}
                onAdvance={advance}
                onGo={go}
                backTo={backTo}
                onSave={(response, announce = true) => {
                  setDetail({ ...detail, response });
                  if (announce) setStatus("Response saved");
                }}
              />
            </>
          )}
          {!loading && !loadError && !adding && !detail && (
            <QuestionIndex
              decisions={primaryQuestions}
              onGo={(id) => void go(id)}
            />
          )}
        </div>
      )}
    </section>
  );
}

export const pages: PluginAdminExports["pages"] = { "/review": DecisionsPage };
