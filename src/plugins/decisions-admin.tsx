import "../styles/loading.css";
import { withFinder } from "./admin-finder";
import {
  Eraser as EraserIcon,
  History as HistoryIcon,
  Plus as PlusIcon,
  RefreshCw as RefreshCwIcon,
  Trash2 as Trash2Icon,
  Undo2 as Undo2Icon,
} from "lucide-react";
import { FollowingReviewPage } from "./following-review";
import { followingReview } from "../lib/private-social-review";
import { Button } from "@cloudflare/kumo";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { useBlocker, useLocation, useRouter } from "@tanstack/react-router";
import type { PluginAdminExports } from "emdash";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  adminDecisions,
  allDecisionChoices,
  noDecisionChoice,
  deferDecisionChoice,
  delegateDecisionChoice,
  rejectDecisionChoice,
  decisionPreview,
  designCaptureUrl,
  decisionImageTypes,
  decisionImageUrl,
  decisionMediaUrl,
  decisionPriorityFactors,
  decisionReactionLabels,
  decisionArtworkReturn,
  decisionResponseRevision,
  findSavedDecisionResponse,
  isStudioComparisonSource,
  isQueuedDecision,
  maxDecisionImageBytes,
  readDecisions,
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
import { rememberDecisionLink, restoreDecisionLink } from "./decision-navigation-focus";
import type {
  researchInput,
  ResearchReply,
} from "../lib/decision-research-contract";
import type { z } from "zod";
import OwnerFeedback, { DecisionAgentOutcomes } from "../components/OwnerFeedback";
import { DecisionResponseContent } from "./decision-response-content";
import { Explain } from "../components/Explain";
import { OpportunityReview, CorrectionDiff } from "./opportunity-review";
import type { OpportunityReviewInput, ReviewQueue as OpportunityQueue } from "../lib/opportunity-review-contract";
import { DecisionAuthor } from "./decision-author";
import { ComposerPriorityPanel } from "./composer-priority-panel";
import { commandCentreReturn, priorityDecisionId } from "../lib/composer-priority-decision";
import { bindControlMaterial } from "../browser/control-material";
import { ShareDesignStudy } from "./share-design-study";
import { decisionDiagram, eventTrayExample, eventTrayReviewReturn } from "../lib/event-tray-diagrams";
import { DecisionDiagram } from "./decision-diagram";
import "../styles/control-material.css";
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
const priorities = "priorities";
const isResearchView = (value: string | null): value is ResearchView =>
  researchViews.some((view) => view === value);
const decisionContextKeys = [
  "reviewQuery", "reviewProject", "reviewCategory", "reviewAt",
  "repo", "issue", "issueStatus", "issuePage", "issueQuery",
] as const;

function questionLocation(id: string, current?: URLSearchParams) {
  const query = new URLSearchParams(
    id === overview || id === authoring || id === priorities || isResearchView(id)
      ? { view: id }
      : { id },
  );
  for (const key of decisionContextKeys) {
    const value = current?.get(key);
    if (value) query.set(key, value);
  }
  if (current && eventTrayReviewReturn(id, current)) query.set("fromExample", eventTrayExample.id);
  const fromProject = commandCentreReturn(current?.get("fromProject") ?? null);
  if (fromProject) query.set("fromProject", fromProject);
  const anchor = id === priorities && query.has("repo") ? "#priorities-project-issues" : "";
  return `${adminDecisions}?${query}${anchor}`;
}
const endpoint = "/_emdash/api/plugins/composer-decisions/";
const percent = new Intl.NumberFormat("en-AU", {
  style: "percent",
  maximumFractionDigits: 1,
});
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";

async function call<T>(
  route: "opportunity" | "review-session" | "read" | "record" | "research" | "artwork" | "add",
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

function DesignComparison({ decision, selected, choose, pending, study }: {
  study: DecisionDetail["designComparison"];
  decision: Decision;
  selected: string[];
  choose: (id: string) => void;
  pending: boolean;
}) {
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
  const picker = useRef<HTMLSelectElement>(null);
  const candidate = alternatives.find((option) => option.id === candidateId);
  if (!baseline?.capture || !candidate?.capture) return null;
  const paired = alternatives.length === 1;

  return (
    <section
      className="decision-comparison"
      data-paired={paired || undefined}
      aria-labelledby="decision-comparison-title"
    >
      <h3 id="decision-comparison-title">Compare designs</h3>
      {study && (
        <ShareDesignStudy
          study={study}
          decision={decision}
          preview={(id) => {
            setCandidateId(id);
            picker.current?.focus();
            picker.current?.scrollIntoView({ block: "center" });
          }}
        />
      )}
      {!paired && <label className="decision-comparison-picker">
        Alternative
        <select
          ref={picker}
          value={candidateId}
          onChange={(event) => setCandidateId(event.currentTarget.value)}
        >
          {alternatives.map((option) => (
            <option key={option.id} value={option.id}>
              {option.title}
            </option>
          ))}
        </select>
      </label>}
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
      {!paired && decision.maxSelections === 1 && (
        <button
          type="button"
          className="decision-capture-choice"
          disabled={pending}
          aria-pressed={selected.includes(candidate.id)}
          onClick={() => choose(candidate.id)}
        >
          Choose {candidate.title}
        </button>
      )}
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

type QuestionFilters = { query: string; project: string; category: string };
const emptyQuestionFilters: QuestionFilters = { query: "", project: "", category: "" };
const responseEffects: Record<string, string> = {
  [rejectDecisionChoice]: "Record why this question needs to change.",
  [deferDecisionChoice]: "Set this question aside for later review.",
  [delegateDecisionChoice]: "Record agent follow-up. Execution needs a separate handoff.",
};

function matchesQuestion(entry: DecisionSummary, filters: QuestionFilters) {
  if (filters.project && entry.project !== filters.project) return false;
  if (filters.category && entry.category !== filters.category) return false;
  const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = [
    entry.question, entry.reviewCopy?.title, entry.reviewCopy?.explanation,
    entry.project, entry.category, ...(entry.optionTitles ?? []), ...(entry.tags ?? []),
  ].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}

type ReviewQueue = {
  interview?: string;
  filters?: QuestionFilters;
};

function nextReview(
  entries: DecisionSummary[],
  current: string,
  queue: ReviewQueue,
  skipped: ReadonlySet<string>,
) {
  return entries.find((entry) => {
    if (entry.id === current || skipped.has(entry.id) || entry.archived || entry.status !== "open") return false;
    if (queue.interview) return entry.interview === queue.interview;
    return isQueuedDecision(entry) && (!queue.filters || matchesQuestion(entry, queue.filters));
  })?.id;
}

function QuestionIndex({
  decisions,
  filters,
  setFilters,
  onGo,
}: {
  decisions: DecisionSummary[];
  filters: QuestionFilters;
  setFilters: (filters: QuestionFilters) => void;
  onGo: (id: string) => void;
}) {
  const filtering = Boolean(filters.query.trim() || filters.project || filters.category);
  const projects = [...new Set(decisions.map(({ project }) => project))].sort();
  const categories = [...new Set(decisions.flatMap(({ category }) => category ?? []))].sort();
  const matches = decisions.filter((entry) => matchesQuestion(entry, filters));
  const ready = matches.filter((entry) => entry.readiness === "ready");
  const unassessed = matches.filter((entry) => entry.readiness === "unassessed");
  const agent = matches.filter((entry) => entry.nextActor === "agent");
  const deferred = matches.filter((entry) => entry.readiness === "deferred");
  const earlier = matches.filter((entry) => entry.readiness === "superseded");
  const next = matches.find(isQueuedDecision);

  function list(entries: DecisionSummary[], showNextStep = false) {
    return (
      <ul>
        {entries.map((entry) => (
          <li key={entry.id}>
            <button type="button" data-decision-row={entry.id} onClick={() => onGo(entry.id)}>
              <span className="decision-index-question">
                <small>{entry.project}{entry.category && ` · ${entry.category}`}</small>
                <span>{entry.reviewCopy?.title ?? entry.question}</span>
                {entry.reviewCopy ? (
                  <span className="decision-index-reason">{entry.reviewCopy.explanation}</span>
                ) : (entry.optionTitles?.length === 2 && (
                  <span className="decision-index-reason">{entry.optionTitles.join(" or ")}</span>
                ))}
                {showNextStep && <span className="decision-index-reason">{entry.reason}</span>}
                {filtering && entry.tags?.length ? (
                  <span className="decision-index-reason">{entry.tags.join(" · ")}</span>
                ) : null}
              </span>
              {showNextStep && <small>{readinessLabels[entry.readiness]}</small>}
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
          <button type="button" className="decision-primary" onClick={() => onGo(next.id)}>
            Start answering
          </button>
        )}
      </div>
      <div className="decision-research-form decision-question-filters" role="search" aria-label="Find decisions">
        <label>
          Search questions and tags
          <input type="search" value={filters.query}
            onChange={(event) => setFilters({ ...filters, query: event.currentTarget.value })} />
        </label>
        <label>
          Project
          <select value={filters.project}
            onChange={(event) => setFilters({ ...filters, project: event.currentTarget.value })}>
            <option value="">All projects</option>
            {projects.map((project) => <option key={project}>{project}</option>)}
          </select>
        </label>
        <label>
          Category
          <select value={filters.category}
            onChange={(event) => setFilters({ ...filters, category: event.currentTarget.value })}>
            <option value="">All categories</option>
            {categories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        {filtering && (
          <button type="button" onClick={() => setFilters(emptyQuestionFilters)}><EraserIcon size={16} aria-hidden="true" /> Clear filters</button>
        )}
      </div>
      {filtering && (
        <p role="status">{matches.length === 1 ? "1 matching question" : `${matches.length} matching questions`}</p>
      )}
      {ready.length > 0 && (
        <>
          <h3>Your turn</h3>
          {list(ready)}
        </>
      )}
      {!filtering && !ready.length && !unassessed.length && (
        <p>
          You’re caught up.{" "}
          <a href={questionLocation("feedback")}>See your saved feedback</a>
        </p>
      )}
      {unassessed.length > 0 && (
        <>
          <h3>New questions</h3>
          {list(unassessed)}
        </>
      )}
      {[
        { label: "Agent follow-up", entries: agent, showNextStep: true },
        { label: "Deferred", entries: deferred },
        { label: "Earlier questions", entries: earlier },
      ]
        .filter(({ entries }) => entries.length > 0)
        .map(({ label, entries, showNextStep }) => (
          <details className="decision-evidence decision-index-group" key={label} open={filtering || undefined}>
            <summary>{label} ({entries.length})</summary>
            {list(entries, showNextStep)}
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
  focusedReview,
  position,
  total,
  previous,
  next,
  onSave,
  onAdvance,
  onGo,
  backTo,
  backToArtwork,
  backToExample,
}: {
  detail: DecisionDetail;
  focusedReview: boolean;
  position: number;
  total: number;
  previous?: string;
  next?: string;
  onSave: (response: DecisionResponse, announce?: boolean) => void;
  onAdvance: (skip: boolean) => void;
  onGo: (id: string) => void;
  backTo: string;
  backToArtwork: string | null;
  backToExample: string | null;
}) {
  const { decision, response } = detail;
  const comparison = decision.sources.find(({ url }) => isStudioComparisonSource(url));
  const contextSources = decision.sources.filter(({ url }) => url !== comparison?.url);
  const [selected, setSelected] = useState(response?.selected ?? []);
  const [choiceEdited, setChoiceEdited] = useState(false);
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
  const returningToArtwork = useRef(false);
  const submitResponse = useRef<HTMLButtonElement>(null);
  const actionBar = useRef<HTMLDivElement>(null);
  const materialChoice = useRef<HTMLButtonElement>(null);
  const { maxSelections, options, recommendation, recommendationReview } =
    decision;
  const single = maxSelections === 1;
  const hasDiagrams = options.some((option) => decisionDiagram(decision.id, option));
  useEffect(() => {
    if (hasDiagrams && actionBar.current && materialChoice.current)
      return bindControlMaterial(actionBar.current, materialChoice.current);
  }, [hasDiagrams]);
  const special = specialDecisionChoices(decision);
  const isDirectChoice = (id: string) => id === allDecisionChoices || id === noDecisionChoice;
  const visibleOptions = [
    ...options,
    ...special.filter((option) => isDirectChoice(option.id)).map((option) => ({
      ...option,
      pitch: "",
      preview: undefined,
      diagram: undefined,
      pro: undefined,
      con: undefined,
    })),
  ];
  const otherOptions = special.filter((option) => !isDirectChoice(option.id));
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

  const prefill = !focusedReview && !response && !decision.archived && !choiceEdited && !staleSuggestion ? preferred : undefined;
  const shownChoices = prefill ? [prefill.id] : selected;

  useEffect(() => {
    if (!backToArtwork) return;
    const reset = () => { returningToArtwork.current = false; };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, [backToArtwork]);

  useBlocker({
    disabled: !isDirty && !pending,
    enableBeforeUnload: () => !returningToArtwork.current && (isDirty || pending),
    shouldBlockFn: () =>
      moving.current ||
      pending ||
      (isDirty &&
        !window.confirm(
          "Leave this question and discard your unsaved changes?",
        )),
  });

  async function move(id: string | null, suggestedChoice?: string, stay = false) {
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
        if (stay && response)
          setHistory((earlier) => [response, ...earlier.filter(({ revision }) => revision !== response.revision)]);
        setConflict(undefined);
      }
      if (stay) return;
      if (id === null && backToArtwork) {
        returningToArtwork.current = true;
        window.location.assign(backToArtwork);
      } else if (id === null) onAdvance(!isDirty && !suggestedChoice);
      else onGo(id);
    } catch (failure) {
      returningToArtwork.current = false;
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
    setChoiceEdited(false);
    setNote(saved?.note ?? "");
    setReaction(saved?.reaction ?? null);
    setMedia(saved?.media ?? []);
    setImage(undefined);
    setConflict(undefined);
    setError("");
  }

  function undoResponse(form: HTMLFormElement | null) {
    const edited = form?.querySelector<HTMLInputElement>(".decision-choice input:checked");
    restore(response);
    // Undo disappears on restore. Wait for React to restore checked and disabled states.
    requestAnimationFrame(() => {
      if (!form?.isConnected || document.activeElement !== document.body) return;
      const options = form.querySelectorAll<HTMLInputElement>(".decision-choice input:enabled");
      const visible = Array.from(options).filter((input) => input.getClientRects().length);
      const target = visible.find((input) => input.checked) ?? visible.find((input) => input === edited) ?? visible[0];
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center", behavior: "instant" });
    });
  }

  function setChoice(id: string, checked: boolean) {
    setError("");
    setChoiceEdited(true);
    if (single || special.some((option) => option.id === id)) {
      setSelected(checked ? [id] : []);
      return;
    }
    const ordinary = shownChoices.filter(
      (value) => !special.some((option) => option.id === value),
    );
    setSelected(checked ? [...ordinary, id] : ordinary.filter((value) => value !== id));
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
    backTo === priorities
      ? "Composer priorities"
      : backTo === "intel"
      ? "Intelligence"
      : backTo === "share"
        ? "Share index"
        : backTo === "projects"
          ? "Projects"
          : "Question list";
  const readyToSave = Boolean(prefill) || (isDirty && !empty);
  const saveHere = hasDiagrams && readyToSave && !backToArtwork && !focusedReview;
  const primaryLabel = pending
    ? "Saving…"
    : backToArtwork
      ? (readyToSave ? "Save & return to artwork" : "Return to artwork")
      : saveHere ? "Save response"
      : focusedReview ? (next ? "Save & next" : "Save & finish")
      : readyToSave
        ? (next ? "Save & next" : "Save & return")
        : next || focusedReview
          ? (response ? "Next question" : "Skip for now")
          : backLabel;

  return (
    <article className="decision-question" data-diagram-review={hasDiagrams || undefined}
      data-focused-review={focusedReview || undefined}>
      <div className="decision-review-navigation">
        <button
          type="button"
          disabled={pending}
          onClick={() => void move(backTo)}
        >
          {backLabel}
        </button>
        {backToArtwork && <a href={backToArtwork}>Return to artwork</a>}
        {backToExample && <a href={backToExample}>Return to diagrams</a>}
        {position > 0 && (
          <span className="decision-position">Question {position} of {total}</span>
        )}
      </div>
      {focusedReview && position > 0 && (
        <progress className="decision-session-progress" aria-label="Question in this review"
          value={position} max={total} />
      )}
      <h2 tabIndex={-1} data-decision-heading>
        {decision.reviewCopy?.title ?? decision.question}
      </h2>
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
      <div className="decision-brief">
        {decision.reviewCopy && decision.reviewCopy.explanation !== decision.context && (
          <p>{decision.reviewCopy.explanation}</p>
        )}
        {(!focusedReview || !decision.reviewCopy || decision.reviewCopy.explanation === decision.context) && (
          <p className="decision-full-context">{decision.context}</p>
        )}
      </div>
      {((focusedReview && decision.reviewCopy && decision.reviewCopy.explanation !== decision.context) ||
        contextSources.length > 0 || (decision.reviewCopy && decision.reviewCopy.title !== decision.question)) && (
        <Explain label={focusedReview ? "Full context" : "Original brief and sources"}>
          {decision.reviewCopy && decision.reviewCopy.title !== decision.question && <p>{decision.question}</p>}
          {focusedReview && decision.reviewCopy && decision.reviewCopy.explanation !== decision.context && (
            <p className="decision-full-context">{decision.context}</p>
          )}
          {contextSources.length > 0 && (
            <ul className="decision-context-sources" aria-label="Sources">
              {contextSources.map(({ url, label }, index) => (
                <li key={`${url}-${index}`}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>
              ))}
            </ul>
          )}
        </Explain>
      )}
      {comparison && (
        <a className="decision-comparison-link" href={comparison.url} target="_blank" rel="noreferrer">
          {comparison.label}
        </a>
      )}
      {recommendation && preferred && !focusedReview && (
        <div className="decision-recommendation">
          <strong>Recommended · {preferred.title}</strong>
          <p>{recommendation.basis}</p>
        </div>
      )}
      {detail.openingEvidence && (
        <section className="decision-opening-evidence" aria-labelledby="decision-opening-title">
          <h3 id="decision-opening-title">Earlier phone layouts</h3>
          <div>
            {detail.openingEvidence.map(({ digest, title, alt }) => (
              <figure key={digest}>
                <a href={designCaptureUrl(digest)} target="_blank" rel="noreferrer"
                  aria-label={`Open full capture: ${title} (new tab)`}>
                  <img src={designCaptureUrl(digest)} alt={alt} />
                </a>
                <figcaption>{title}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
      {decision.correction && <>
        <CorrectionDiff {...decision.correction}/>
        <a href={adminDecisions+"?view=new&opportunity="+decision.id}>Revise this correction</a>
      </>}
      {detail.relatedWork && (
        <section className="decision-linked-work" aria-label="Linked work">
          <a href={detail.relatedWork.result}>{detail.relatedWork.title}</a>
          <a href={detail.relatedWork.issue}>Follow the work on GitHub</a>
        </section>
      )}
      {detail.openingEvidence && detail.review.nextActor === "agent" && (
        <p className="decision-follow-up-state">
          <strong>Agent follow-up</strong>
          <span>{detail.review.reason}</span>
        </p>
      )}
      {detail.identityComparison && (
        <details className="decision-evidence" key={detail.briefRevision}>
          <summary>What changed when Clef saw the logos in reverse?</summary>
          <div className="decision-evidence-inner">
          {detail.identityComparison.status === "inconclusive" ? <>
            <p>The orange blocks are the historical reference. The live mark uses Ink. Both top choices changed when Clef saw the same 32 images in reverse.</p>
            {detail.identityComparison.winners.slice(0,2).map((run,i) => (
              <p key={run.id}><strong>{i ? "Reverse order" : "First order"}</strong> · Musical character · {run.symbol.title} · Small silhouette · {run.scale.title}</p>
            ))}
            <p>Clef matched {detail.identityComparison.matched} of {detail.identityComparison.total} descriptions in a separate test that included Ink. Your selection stays independent.</p>
          </> : <p>The saved comparison uses different images.</p>}
          <p>To keep Ink or discuss Cue or Octave, leave the original options unchecked and add a note.</p>
          <p><a href="/share/compare/identity?mark=ink" target="_blank" rel="noreferrer">Open the editable identity kit</a></p>
          <a href={detail.identityComparison.studyUrl} target="_blank" rel="noreferrer">See the marks at 16, 32 and 48 pixels</a>
          </div>
        </details>
      )}
      {decision.baseline && (
        <DesignComparison
          study={detail.designComparison}
          key={detail.briefRevision}
          decision={decision}
          selected={selected}
          pending={pending}
          choose={(id) => {
            setChoice(id, true);
            submitResponse.current?.focus();
          }}
        />
      )}
      {detail.artworkPreview && (
        <figure className="decision-subject">
          <img
            src={detail.artworkPreview.thumbnailUrl}
            alt={detail.artworkPreview.alt}
          />
          <figcaption>
            <a href={detail.artworkPreview.url} target="_blank" rel="noreferrer">
              Open full artwork
            </a>
          </figcaption>
        </figure>
      )}
      {decision.subject && !detail.artworkPreview && (
        <p className="decision-context">The original artwork preview is unavailable.</p>
      )}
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
      <form
        onKeyDown={(event) => {
          if (!focusedReview || !readyToSave || pending || event.repeat ||
            event.nativeEvent.isComposing || event.key !== "Enter" ||
            !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }}
        onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
          event.preventDefault();
          void move(null, prefill?.id, saveHere);
        }}
      >
        <fieldset disabled={pending}>
          <legend>
            {single ? "Choose one" : `Choose up to ${maxSelections}`}
          </legend>
          <ol className="decision-options">
            {visibleOptions.map((option) => {
              const checked = shownChoices.includes(option.id);
              const recommended = option.id === preferred?.id;
              const diagram = decisionDiagram(decision.id, option);
              const descriptionId = `${decision.id}-${option.id}-description`;
              return (
                <li
                  key={option.id}
                  className="decision-option"
                  data-selected={checked || undefined}
                  data-diagram={Boolean(diagram) || undefined}
                >
                  {diagram && (
                    <DecisionDiagram diagram={diagram} title={option.title} id={`${descriptionId}-preview`} disabled={pending} />
                  )}
                  <label className="decision-choice">
                    <input
                      type={single ? "radio" : "checkbox"}
                      name={single ? `option-${decision.id}` : undefined}
                      checked={checked}
                      disabled={
                        !single &&
                        !checked &&
                        shownChoices.length >= maxSelections &&
                        !isDirectChoice(option.id) &&
                        !special.some((choice) => selected.includes(choice.id))
                      }
                      aria-label={option.title}
                      aria-describedby={recommended || option.pitch || option.pro || option.con ? descriptionId : undefined}
                      onChange={(event) =>
                        setChoice(option.id, event.currentTarget.checked)
                      }
                    />
                    <span>
                      <strong>{option.title}</strong>
                      {(recommended || option.pitch || option.pro || option.con) && (
                        <span id={descriptionId}>
                          {recommended && <span className="decision-recommended">Recommended</span>}
                          {option.pitch && <small>{option.pitch}</small>}
                          {option.pro && <small>Benefit · {option.pro}</small>}
                          {option.con && <small>Trade-off · {option.con}</small>}
                        </span>
                      )}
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
          {otherOptions.length > 0 && (
            <details className="decision-response-disclosure" open={!focusedReview || undefined}>
              <summary>More ways to respond</summary>
              <fieldset className="decision-response-modes">
                <legend className="sr-only">Response types</legend>
                <div className="decision-special-choices">
                  {otherOptions.map((option) => (
                    <label key={option.id} className="decision-choice">
                      <input
                        type={single ? "radio" : "checkbox"}
                        name={single ? `option-${decision.id}` : undefined}
                        checked={selected.includes(option.id)}
                        onChange={(event) =>
                          setChoice(option.id, event.currentTarget.checked)
                        }
                      />
                      <span><strong>{option.title}</strong><small>{responseEffects[option.id]}</small></span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </details>
          )}
          {prefill && <p>Suggested answer selected. Change it or save it below.</p>}
          {(!focusedReview && shownChoices.length > 0 || isDirty) && (
            <div className="decision-choice-tools">
              {shownChoices.length > 0 && (!focusedReview || !single) && (
                <button type="button" onClick={() => { setChoiceEdited(true); setSelected([]); }}>
                  <EraserIcon size={16} aria-hidden="true" /> Clear choices
                </button>
              )}
              {isDirty && (
                <button type="button" onClick={(event) => undoResponse(event.currentTarget.form)}>
                  <Undo2Icon size={16} aria-hidden="true" /> Undo changes
                </button>
              )}
            </div>
          )}
          {recommendation && preferred && (
            <details className="decision-evidence decision-disclosure">
              <summary>{focusedReview ? `Recommendation · ${preferred.title}` : "Why this recommendation?"}</summary>
              <div className="decision-evidence-inner">
                {focusedReview && <p>{recommendation.basis}</p>}
                {recommendationReview && (
                  <p>
                    Evidence reviewed{" "}
                    <time dateTime={recommendationReview.evaluatedAt}>
                      {new Date(recommendationReview.evaluatedAt).toLocaleDateString(
                        "en-AU",
                        { dateStyle: "medium" },
                      )}
                    </time>
                  </p>
                )}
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
                    </div>
                  ))}
                </dl>
              </div>
            </details>
          )}
          <details className="decision-note" open={!focusedReview || Boolean(response?.note) || undefined}>
            <summary>{response?.note ? "Your note" : "Add a note"}</summary>
            <label className="sr-only" htmlFor="decision-note">Your note</label>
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
          </details>
          <details className="decision-evidence decision-disclosure">
            <summary>
              React or attach media
              {(savedImage || image || mediaLinks.length > 0) && (
                <>
                  {" "}
                  · {Number(Boolean(savedImage || image)) +
                    mediaLinks.length}{" "}
                  added
                </>
              )}
            </summary>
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
                    <Trash2Icon size={16} aria-hidden="true" /> Remove from this response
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
                    <Trash2Icon size={16} aria-hidden="true" /> Remove
                  </button>
                </div>
              ))}
              {media.length < 4 && (
                <button type="button" onClick={() => setMedia([...media, ""])}>
                  <PlusIcon size={16} aria-hidden="true" /> Add a media link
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
              <HistoryIcon size={16} aria-hidden="true" /> Use saved response
            </button>
          </div>
        )}
        {error && (
          <p className="decision-error" role="alert">
            {error}
          </p>
        )}
        {staleSuggestion && (
          <p className="decision-error" role="alert">{staleSuggestion}</p>
        )}
        <div
          ref={actionBar}
          className={hasDiagrams ? "decision-actions composer-control-material" : "decision-actions"}
          data-draft={hasDiagrams && isDirty || undefined}
        >
          {hasDiagrams && (
            <button ref={materialChoice} type="button" aria-label="Solid controls" hidden>Solid</button>
          )}
          {(focusedReview || prefill && next) && !isDirty && (
            <button type="button" disabled={pending} onClick={() => void move(null)}>
              {response ? "Next question" : "Skip for now"}
            </button>
          )}
          {previous && !focusedReview && (
            <button
              type="button"
              disabled={pending}
              onClick={() => void move(previous)}
            >
              Previous question
            </button>
          )}
          <Button
            ref={submitResponse}
            type="submit"
            className="decision-primary"
            disabled={pending || focusedReview && !readyToSave}
            aria-keyshortcuts={focusedReview && readyToSave ? "Meta+Enter Control+Enter" : undefined}
            aria-label={position ? `${primaryLabel} from question ${position}` : primaryLabel}
          >
            {primaryLabel}
            {focusedReview && readyToSave && !pending && <kbd aria-hidden="true">⌘ ↵</kbd>}
          </Button>
        </div>
      </form>
      <details className="decision-evidence decision-disclosure">
        <summary>Question history and follow-up</summary>
        <DecisionAgentOutcomes
          key={detail.briefRevision}
          id={decision.id}
          revision={detail.briefRevision}
        />
        <OwnerFeedback
          key={`${decision.id}:${detail.briefRevision}`}
          target={{ type: "decision", id: decision.id, revision: detail.briefRevision }}
          label="Send feedback to Inbox"
        />
        {(decision.id === "owner-feedback-next" ||
          decision.id === "composer-feedback-entry") && (
          <a href="/_emdash/admin/plugins/composer-stacks/enquiries#owner-feedback">
            Open owner feedback in Inbox
          </a>
        )}
        <ReviewContext
          review={detail.review}
          interpretation={detail.interpretation}
        />
        {detail.followUps.length > 0 && (
          <ul className="decision-media-links" aria-label="Follow-up questions">
            {detail.followUps.map((brief) => (
              <li key={brief.id}>
                <a href={brief.url}>Follow-up · {brief.reviewCopy?.title ?? brief.question}</a>
              </li>
            ))}
          </ul>
        )}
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
      </details>
    </article>
  );
}

async function opportunityRequest(input: OpportunityReviewInput, signal?: AbortSignal) {
  if (input.action === "list") return call<OpportunityQueue>("opportunity", input, signal);
  const { decision } = await call<{ decision: Decision }>("opportunity", input);
  const saved = await call<DecisionDetail>("read", { id: decision.id });
  if (!decision.correction || saved.decision.id !== decision.id ||
      JSON.stringify(saved.decision.correction) !== JSON.stringify(decision.correction))
    throw Error("Could not confirm the correction.");
  return decision.id;
}

function DecisionsPage({ search }: { search: string }) {
  const params = new URLSearchParams(search);
  const view = params.get("view");
  const research = isResearchView(view) ? view : null;
  const showingPriorities = view === priorities;
  const adding = view === authoring;
  const correction = params.get("opportunity");
  const requested =
    research ?? (view === overview || adding || showingPriorities ? view : params.get("id"));
  const router = useRouter();
  const [decisions, setDecisions] = useState<DecisionSummary[]>([]);
  const questionFilters: QuestionFilters = {
    query: (params.get("reviewQuery") ?? "").slice(0, 180),
    project: params.get("reviewProject") ?? "",
    category: params.get("reviewCategory") ?? "",
  };
  const fromProject = commandCentreReturn(params.get("fromProject"));
  const lastReview = useRef<string | null>(null);
  const [sessionOrder, setSessionOrder] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => new Set<string>());
  const preload = useRef<{ id: string; detail: Promise<DecisionDetail | undefined>; abort: () => void } | null>(null);
  const advancing = useRef<{ id: string; prepared: typeof preload.current } | null>(null);
  const [detail, setDetail] = useState<DecisionDetail>();
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("");
  const content = useRef<HTMLElement>(null);
  const focusNext = useRef(false);

  function setQuestionFilters(filters: QuestionFilters) {
    const next = new URLSearchParams(window.location.search);
    next.delete("reviewAt");
    for (const [key, value] of [
      ["reviewQuery", filters.query.slice(0, 180)],
      ["reviewProject", filters.project],
      ["reviewCategory", filters.category],
    ]) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.history.replace(questionLocation(overview, next));
  }

  function go(id: string, ignoreBlocker = true) {
    const current = new URLSearchParams(window.location.search);
    const selected = current.get("id") ?? lastReview.current;
    if (selected) current.set("reviewAt", selected);
    focusNext.current = true;
    router.history.push(questionLocation(id, current), undefined, { ignoreBlocker });
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setLoadError("");
    if (research || showingPriorities) {
      setDetail(undefined);
      setLoading(false);
      return () => controller.abort();
    }
    async function load() {
      const transition = advancing.current;
      advancing.current = null;
      if (transition && requested === transition.id) {
        signal.addEventListener("abort", () => transition.prepared?.abort(), { once: true });
        const prepared = await transition.prepared?.detail;
        if (signal.aborted) return;
        const next = prepared ?? await call<DecisionDetail>("read", { id: requested }, signal);
        if (!signal.aborted) setDetail(next);
        return;
      }
      const [index, next] = requested
        ? await Promise.all([
            call<{ decisions: DecisionSummary[] }>("read", {}, signal),
            requested === overview || requested === authoring
              ? undefined
              : call<DecisionDetail>("read", { id: requested }, signal),
          ])
        : await call<{ decisions: DecisionSummary[]; detail?: DecisionDetail }>("review-session", {}, signal)
            .then((session) => [session, session.detail] as const);
      if (signal.aborted) return;
      setDecisions(index.decisions);
      const order = index.decisions.filter(isQueuedDecision).map(({ id }) => id);
      setSessionOrder((previous) => !requested || requested === overview
        ? order
        : [...new Set([...previous, ...order])]);
      if (requested === overview) setSkipped(new Set());
      setDetail(next);
    }
    void load()
      .catch((error) => {
        if (!signal.aborted) setLoadError(errorMessage(error));
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [requested, research, showingPriorities, attempt, router.history]);

  useEffect(() => {
    if (loading || showingPriorities) return;
    if (requested && !research && !adding && requested !== overview && requested !== detail?.decision.id) return;
    if (detail && (!requested || detail.decision.id === requested)) lastReview.current = detail.decision.id;
    const selected = new URLSearchParams(window.location.search).get("reviewAt") ?? lastReview.current;
    if (requested === overview && selected) {
      const row = Array.from(content.current?.querySelectorAll<HTMLElement>("[data-decision-row]") ?? [])
        .find((entry) => entry.dataset.decisionRow === selected && entry.getClientRects().length);
      if (row) {
        focusNext.current = false;
        row.focus();
        return;
      }
    }
    const heading = content.current?.querySelector<HTMLElement>("[data-decision-heading]");
    if (focusNext.current && heading) {
      focusNext.current = false;
      heading.focus({ preventScroll: true });
      content.current?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [loading, requested, detail?.decision.id, showingPriorities, research, adding]);

  const interview = detail?.decision.interview;
  const primaryQuestions = decisions.filter((entry) => !entry.interview);
  const current = primaryQuestions.find((entry) => entry.id === detail?.decision.id);
  const queue: ReviewQueue = {
    interview,
    filters: current && matchesQuestion(current, questionFilters) ? questionFilters : undefined,
  };
  const active = interview
    ? decisions.filter(
        (entry) => !entry.archived && entry.interview === interview,
      )
    : sessionOrder.flatMap(
        (id) => primaryQuestions.find(
          (entry) => entry.id === id && (!queue.filters || matchesQuestion(entry, queue.filters)),
        ) ?? [],
      );
  const backTo =
    interview === priorities
      ? priorities
      : interview === "policy"
      ? "intel"
      : interview === "artwork"
        ? "share"
        : interview
          ? "projects"
          : overview;
  const next = detail ? nextReview(decisions, detail.decision.id, queue, skipped) : undefined;
  useEffect(() => {
    if (!next || loading || loadError) return;
    const controller = new AbortController();
    const prepared = {
      id: next,
      detail: call<DecisionDetail>("read", { id: next }, controller.signal).catch(() => undefined),
      abort: () => controller.abort(),
    };
    preload.current = prepared;
    return () => {
      if (preload.current !== prepared) return;
      preload.current = null;
      controller.abort();
    };
  }, [next, loading, loadError]);

  function advance(skip: boolean) {
    if (!detail) return;
    if (skip) setSkipped((previous) => new Set([...previous, detail.decision.id]));
    if (next) {
      const prepared = preload.current?.id === next ? preload.current : null;
      if (prepared) preload.current = null;
      advancing.current = { id: next, prepared };
    }
    go(next ?? backTo);
  }
  const completed = active.filter((entry) => entry.status !== "open").length;
  const position = detail
    ? active.findIndex((entry) => entry.id === detail.decision.id)
    : -1;

  const reviewing = Boolean(detail && (!requested || requested === detail.decision.id));
  const visualReview = reviewing &&
    detail?.decision.options.some((option) => decisionDiagram(detail.decision.id, option));
  const focusedReview = reviewing && !interview && !visualReview && !decisionArtworkReturn(params);
  const [sectionsOpen, setSectionsOpen] = useState(false);

  return (
    <section
      className="portfolio-decisions"
      data-reviewing={reviewing || undefined}
      data-focused-review={focusedReview || undefined}
      data-visual-review={visualReview || undefined}
      aria-labelledby="decisions-title"
      ref={content}
    >
      <header className="decision-progress">
        <div>
          <h1 id="decisions-title">Decisions</h1>
          {(visualReview || focusedReview) && (
            <button type="button" className="decision-sections-toggle" aria-expanded={sectionsOpen}
              aria-controls="decision-sections" onClick={() => setSectionsOpen((open) => !open)}>
              Sections
            </button>
          )}
          {!reviewing && !research && !showingPriorities && active.length > 0 && (
            <p>
              {completed} of {active.length} questions reviewed in this queue
            </p>
          )}
          {!reviewing && !research && !showingPriorities && !adding && !loading && !loadError && (
            <button type="button" onClick={() => go(authoring, false)}>
              New decision
            </button>
          )}
        </div>
        {!reviewing && !research && !showingPriorities && active.length > 0 && (
          <progress
            aria-label="Questions reviewed"
            value={completed}
            max={active.length}
          />
        )}
      </header>
      <nav id="decision-sections" className="decision-research-nav" aria-label="Decision sections" data-open={sectionsOpen || undefined}>
          <a href={followingReview}>X following review</a>
          <button
            type="button"
            aria-current={!showingPriorities && !research && !interview ? "page" : undefined}
            onClick={() => go(overview, false)}
          >
            Reviews
          </button>
          <button
            type="button"
            aria-current={showingPriorities ? "page" : undefined}
            onClick={() => go(priorities, false)}
          >
            Priorities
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
          {fromProject && (
            <Button type="button" variant="secondary" onClick={() => router.history.push(fromProject)}>
              Return to project
            </Button>
          )}
        </nav>
      {showingPriorities && (
        <ComposerPriorityPanel search={search} openDecision={() => go(priorityDecisionId, false)} />
      )}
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
      <p className="decision-saved-status" data-empty={!status || undefined} role="status">
        {status}
      </p>
      {!research && !showingPriorities && (
        <div aria-busy={loading}>
          {loading && <p role="status" data-skeleton="detail">Loading question…</p>}
          {!loading && loadError && (
            <div className="decision-error" role="alert">
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
              >
                <RefreshCwIcon size={16} aria-hidden="true" /> Retry
              </button>
              <button type="button" onClick={() => void go(overview)}>
                Review questions
              </button>
            </div>
          )}
          {!loading && !loadError && adding && correction && (
            <OpportunityReview key={correction} prior={correction==="new"?undefined:correction} request={opportunityRequest} done={id=>go(id)}/>
          )}
          {!loading && !loadError && adding && !correction && (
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
          {!loading && !loadError && reviewing && detail && (
            <div className="decision-review-layout" data-with-queue={!focusedReview && active.length > 1 || undefined}>
              {!focusedReview && active.length > 1 && (
                <aside className="decision-review-queue" aria-label="Questions in this review">
                  <h3>Review queue</h3>
                  <ul>
                    {active.map((entry) => (
                      <li key={entry.id}>
                        <button type="button" aria-current={entry.id === detail.decision.id ? "true" : undefined}
                          onClick={() => go(entry.id, false)}>
                          <small>{entry.project}</small>
                          {entry.reviewCopy?.title ?? entry.question}
                        </button>
                      </li>
                    ))}
                  </ul>
                </aside>
              )}
              <DecisionForm
                key={detail.decision.id}
                detail={detail}
                focusedReview={focusedReview}
                position={position + 1}
                total={active.length}
                previous={active[position - 1]?.id}
                next={next}
                onAdvance={advance}
                onGo={go}
                backTo={backTo}
                backToArtwork={decisionArtworkReturn(params)}
                backToExample={eventTrayReviewReturn(detail.decision.id, params)}
                onSave={(response, announce = true) => {
                  setDetail({ ...detail, response });
                  setDecisions((entries) => entries.map((entry) => entry.id === detail.decision.id
                    ? { ...entry, status: response.selected.length ? "selected" : "context" }
                    : entry));
                  if (announce) setStatus("Response saved");
                }}
              />
            </div>
          )}
          {!loading && !loadError && !adding && !detail && (
            <QuestionIndex
              decisions={primaryQuestions}
              filters={questionFilters}
              setFilters={setQuestionFilters}
              onGo={(id) => void go(id)}
            />
          )}
        </div>
      )}
    </section>
  );
}

function SavedDecisionRevision({ id, revision }: { id: string | null; revision: number | null }) {
  const [result, setResult] = useState<{ decision: Decision; response: DecisionResponse | null }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    if (section.current) return restoreDecisionLink(section.current, true);
  }, []);

  useEffect(() => {
    if (!id || revision === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const requestedRevision = revision;
    async function load() {
      const detail = await call<DecisionDetail>("read", { id }, signal);
      if (signal.aborted) return;
      const response = await findSavedDecisionResponse(detail, requestedRevision, async (beforeRevision) => {
        const history = await call<{ revisions: DecisionResponse[] }>("read", { id, beforeRevision }, signal);
        return history.revisions;
      });
      if (!signal.aborted) setResult({ decision: detail.decision, response });
    }
    void load().catch((error) => {
      if (!signal.aborted) setError(errorMessage(error));
    });
    return () => controller.abort();
  }, [id, revision, attempt]);

  return (
    <section className="portfolio-decisions" aria-labelledby="saved-decision-heading" ref={section}>
      <article className="decision-question">
        <h1 id="saved-decision-heading" tabIndex={-1} data-decision-heading>Saved response{revision !== null && ` · revision ${revision}`}</h1>
        {!id || revision === null ? (
          <p>This saved response link is invalid.</p>
        ) : error ? (
          <div role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => {
              setError("");
              setAttempt((value) => value + 1);
            }}><RefreshCwIcon size={16} aria-hidden="true" /> Retry</button>
          </div>
        ) : !result ? (
          <p role="status" data-skeleton="detail">Loading saved response…</p>
        ) : (
          <>
            <h2>{result.decision.reviewCopy?.title ?? result.decision.question}</h2>
            {result.response ? (
              <>
                <p>Saved <time dateTime={result.response.savedAt}>{new Date(result.response.savedAt).toLocaleString("en-AU")}</time></p>
                <DecisionResponseContent decision={result.decision} response={result.response} />
                {(result.decision.blindReview || result.decision.recommendation) && (
                  <p>Recommendation run unavailable for this saved response.</p>
                )}
              </>
            ) : <p>This saved revision is unavailable.</p>}
          </>
        )}
        <a href={questionLocation(id ?? overview)} data-decision-return onClick={rememberDecisionLink}>
          {id ? "Open the current question" : "Review questions"}
        </a>
      </article>
    </section>
  );
}

function DecisionReviewPage() {
  const search = useLocation({ select: (location) => location.searchStr });
  const params = new URLSearchParams(search);
  if (!params.has("revision")) return <DecisionsPage search={search} />;

  const ids = params.getAll("id");
  const id = ids.length === 1 && readDecisions.safeParse({ id: ids[0] }).success ? ids[0] : null;
  const revision = params.has("view") ? null : decisionResponseRevision(params);
  return <SavedDecisionRevision key={`${id}:${revision}`} id={id} revision={revision} />;
}

export const pages: PluginAdminExports["pages"] = withFinder({ "/review": DecisionReviewPage, "/following": FollowingReviewPage });
