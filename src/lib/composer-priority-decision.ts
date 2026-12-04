import {
  adminDecisions,
  type Decision,
} from "./portfolio-decision-contract.ts";
import { normalizePrioritySourceQuery, prioritySourceMaxPage } from "./priority-source-query.ts";

const repository = "https://github.com/loftwah/app-composer";

export const priorityCandidates = [
  {
    number: 1562,
    title: "Improve the native admin",
    outcome: "Make everyday work in EmDash easier to find and complete.",
  },
  {
    number: 1432,
    title: "Unify prioritisation",
    outcome: "Review issues and experiments alongside owner decisions.",
  },
  {
    number: 1596,
    title: "Make project understanding inspectable",
    outcome: "Connect current direction, decisions, evidence and unknowns.",
  },
  {
    number: 658,
    title: "Extend GitHub evidence coverage",
    outcome: "Show more of the source work and its dependencies.",
  },
  {
    number: 970,
    title: "Evaluate Clef’s prioritisation",
    outcome: "Measure ranking quality, stability, latency and cost.",
  },
  {
    number: 117,
    title: "Close the owner communication loop",
    outcome:
      "Carry meaningful changes into correspondence and back to Decisions.",
  },
  {
    number: 1554,
    title: "Qualify AT Protocol uses",
    outcome:
      "Test where portable identity, records and events support useful workflows.",
  },
  {
    number: 663,
    title: "Improve social operations",
    outcome:
      "Connect approved publication and observed outcomes to follow-up decisions.",
  },
] as const;

export function priorityIssueForChoice(choice: string | null | undefined) {
  return priorityCandidates.find(({ number }) => choice === `issue-${number}`);
}

export function priorityReceiptTiming(receiptCreatedAt: string, directionSavedAt: string | null) {
  const receiptSecond = Math.floor(Date.parse(receiptCreatedAt) / 1000);
  const directionSecond = Math.floor(Date.parse(directionSavedAt ?? "") / 1000);
  // GitHub supplies receipt creation times to the nearest recorded second.
  if (receiptSecond < directionSecond) return "Posted before the focus was saved";
  if (receiptSecond > directionSecond) return "Posted after the focus was saved";
  return "Receipt order relative to the saved focus is unknown";
}

export const blueskyExperimentId = "experiment-bluesky-film";
export const blueskyExperimentUrl =
  "https://bsky.app/profile/loftwah.com/post/2sk6zrigkmikq";
export const usePriorityRecommendation = "use-recommendation";
export const requestPriorityEvidence = "request-evidence";

export const composerPrioritiesUrl = `${adminDecisions}?view=priorities`;
function prioritySourceContext(input: URLSearchParams) {
  const state = input.get("issueStatus");
  const page = Number(input.get("issuePage"));
  const query = normalizePrioritySourceQuery(input.get("issueQuery") ?? "");
  const params = new URLSearchParams({
    issueStatus: state === "open" || state === "closed" ? state : "all",
    issuePage: String(Number.isSafeInteger(page) && page >= 1 && page <= prioritySourceMaxPage ? page : 1),
  });
  if (query) params.set("issueQuery", query);
  return params;
}

export function prioritySourceReturnUrl(repository: string, source: URLSearchParams) {
  const params = new URLSearchParams({ view: "priorities", repo: repository });
  for (const [key, value] of prioritySourceContext(source)) params.set(key, value);
  return `${adminDecisions}?${params}#priorities-project-issues`;
}

export function composerIssueReviewUrl(repository: string, issue: number) {
  const params = new URLSearchParams({ view: "priorities", repo: repository, issue: String(issue) });
  return `${adminDecisions}?${params}#priorities-project-issues`;
}

export const priorityDecisionId = "composer-priority-focus";
export const composerFocusDecisionUrl = `${adminDecisions}?id=${priorityDecisionId}`;

const commandCentrePath = "/_emdash/admin/plugins/composer-stacks/command-centre";
export const composerProjectRepository = "loftwah/app-composer";
export const mediaStudioProjectRepository = "loftwah/composer-media-studio";

export function commandCentreReturn(value: string | null) {
  if (!value) return null;
  const [path, search, ...rest] = value.split("?");
  if (path !== commandCentrePath || rest.length || value.includes("#")) return null;
  const input = new URLSearchParams(search);
  const params = new URLSearchParams();
  for (const key of ["repo", "view", "station", "issue"]) {
    const entry = input.get(key);
    if (entry) params.set(key, entry);
  }
  return params.size ? `${commandCentrePath}?${params}` : commandCentrePath;
}

export function withCommandCentreReturn(href: string, from: string) {
  const returnTo = commandCentreReturn(from);
  if (!returnTo) return href;
  const [destination, hash] = href.split("#");
  return `${destination}${destination.includes("?") ? "&" : "?"}fromProject=${encodeURIComponent(returnTo)}${hash ? "#" + hash : ""}`;
}

export function projectUnderstandingAvailable(repository: string) {
  return repository === composerProjectRepository || repository === mediaStudioProjectRepository;
}

export type CommandCentreView = "map" | "understanding" | "pulse" | "plan" | "delivery";

export function commandCentreUrl(repository: string, view: CommandCentreView = "pulse", issueSource?: URLSearchParams) {
  const params = new URLSearchParams();
  if (repository) params.set("repo", repository);
  if (view !== "pulse" || !repository) params.set("view", view);
  if (issueSource) params.set("fromPriorities", prioritySourceContext(issueSource).toString());
  return params.size ? `${commandCentrePath}?${params}` : commandCentrePath;
}
export const composerPriorityDecision = {
  id: priorityDecisionId,
  project: "App Composer",
  category: "Product direction",
  interview: "priorities",
  question: "What should Composer focus on next?",
  context:
    "Choose one focus for the App Composer project. It remains your priority until you revise this decision. Use the note to explain the choice, correct the evidence or say what would change your mind.",
  maxSelections: 1,
  sources: [
    { label: "Unified priority review", url: `${repository}/issues/1432` },
    { label: "Project understanding", url: `${repository}/issues/1596` },
    { label: "Bluesky film placement", url: blueskyExperimentUrl },
  ],
  options: [
    ...priorityCandidates.map(({ number, title, outcome }) => ({
      id: `issue-${number}`,
      title: `${title} (#${number})`,
      pitch: outcome,
      outcome,
      pro: "",
      con: "",
    })),
    {
      id: blueskyExperimentId,
      title: "Review the Bluesky film placement",
      pitch: "Use the published record and available observation windows.",
      outcome: "Decide whether the result warrants further measurement.",
      pro: "",
      con: "",
    },
    {
      id: requestPriorityEvidence,
      title: "Request further evidence",
      pitch: "Use the note to specify the missing evidence.",
      outcome: "Pause the focus decision pending that evidence.",
      pro: "",
      con: "",
    },
    {
      id: usePriorityRecommendation,
      title: "Follow the current recommendation",
      pitch: "Clear the pinned priority or hold.",
      outcome: "An eligible recommendation can guide the next review.",
      pro: "",
      con: "",
    },
  ],
} satisfies Decision;
