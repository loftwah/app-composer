import { projectControls, type ProjectRun } from "./project-run.ts";
import { z } from "zod";
import { adminDecisions, decisionResponseRevision, readDecisions } from "./portfolio-decision-contract.ts";
import { composerProjectRepository, mediaStudioProjectRepository } from "./composer-priority-decision.ts";
import type { CommandCentreRepo, compareReleaseToProduction } from "./command-centre-contract.ts";

export const feedbackInbox = "/_emdash/admin/plugins/composer-stacks/enquiries";
export const feedbackEndpoint = "/_emdash/api/owner-feedback";
export const feedbackKinds = {
  problem: "Problem",
  question: "Question",
  direction: "Direction",
  preference: "Preference",
  praise: "Praise",
  improvement: "Improvement",
} as const;

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
const revision = z.string().regex(/^[a-f0-9]{40,64}$/);
const note = z.string().max(4000).refine((value) => value.trim().length > 0);
const position = z.number().int().min(0).max(35000);
export const projectFeedbackId = z.enum([composerProjectRepository, mediaStudioProjectRepository]);

export type ProjectEvidenceRequest = {
  id: string;
  source: string;
  summary: string;
  state: "open" | ProjectRun["state"];
  updatedAt: string;
};
export type ProjectProductionComparison = ReturnType<typeof compareReleaseToProduction> & { checkedAt?: string };
export const feedbackTarget = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("page"),
    path: z.string().max(220).regex(/^\/(?:[a-z0-9][a-z0-9/-]*)?$/),
    revision,
  }),
  z.strictObject({ type: z.literal("delivery"), id: z.string().regex(/^[1-9][0-9]{0,19}$/), revision }),
  z.strictObject({ type: z.literal("artwork"), id, revision }),
  z.strictObject({
    type: z.literal("film"),
    id: z.literal("keep-a-copy"),
    revision,
    startMs: position,
    endMs: position.optional(),
  }),
  z.strictObject({ type: z.literal("decision"), id, revision }),
  z.strictObject({
    type: z.literal("project"),
    id: projectFeedbackId,
    revision: z.string().regex(/^[a-f0-9]{40}$/),
  }),
]);
export type FeedbackTarget = z.infer<typeof feedbackTarget>;
export type ProjectFeedbackTarget = Extract<FeedbackTarget, { type: "project" }>;

export function feedbackKey(target: FeedbackTarget) {
  return target.type + ":" + (target.type === "page" ? target.path : target.id);
}

export const feedbackEvidenceUrl = z.url({ protocol: /^https$/, hostname: z.regexes.domain })
  .refine((href) => {
    const url = new URL(href);
    return !url.username && !url.password;
  }, "Use an HTTPS source link without credentials.");

export const researchFinding = z.strictObject({
  action: z.literal("research"),
  source: z.enum(["owner", "agent"]).optional(),
  requestId: z.uuid(),
  title: z.string().trim().min(1).max(160),
  issue: z.string().trim().max(300).regex(
    /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/issues\/[1-9][0-9]*$/,
  ),
  report: feedbackEvidenceUrl.max(2048),
  decision: z.string().trim().max(2048).optional(),
  note,
});

export function researchDecisionLink(link: string, origin: string) {
  const url = URL.parse(link, origin);
  if (url?.origin !== origin || url.pathname !== adminDecisions || url.username || url.password)
    return null;
  const ids = url.searchParams.getAll("id");
  if (ids.length !== 1 || !readDecisions.safeParse({ id: ids[0] }).success) return null;
  const responseRevision = decisionResponseRevision(url.searchParams);
  if (url.searchParams.has("revision") && (responseRevision === null || url.searchParams.has("view")))
    return null;
  return { id: ids[0], responseRevision };
}

export type ResearchDecisionReference = {
  id: string;
  revision: string;
  responseRevision?: number;
};

export const ownerActions = {
  ...projectControls,
  reply: "Add a reply",
  keep: "Keep improving",
  return: "Return with feedback",
  partial: "Accept parts",
  satisfied: "Satisfied — close incident",
  reopen: "Reopen incident",
  "resolve-evidence": "Resolve evidence request",
  "reopen-evidence": "Reopen evidence request",
  attempt: "Record a delivered attempt",
} as const;

export const feedbackMutation = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("delegate"), requestId: z.uuid(), threadId: z.uuid(),
    revision: z.number().int().positive(), agentId: z.string().min(1).max(200), note,
  }),
  z.strictObject({
    action: z.literal("open"),
    requestId: z.uuid(),
    target: feedbackTarget,
    kind: z.enum(Object.keys(feedbackKinds) as [keyof typeof feedbackKinds]),
    note,
    incident: z.boolean(),
    annotation: z.string().trim().min(1).max(300).optional(),
  }),
  z.strictObject({
    action: z.literal("attempt"),
    requestId: z.uuid(),
    threadId: z.uuid(),
    revision: z.number().int().positive(),
    note,
    evidence: z.array(feedbackEvidenceUrl).min(1).max(6),
  }),
  z.strictObject({
    action: z.enum(["pause", "resume", "stop", "redirect", "takeover", "reply", "keep", "return", "partial", "satisfied", "reopen", "resolve-evidence", "reopen-evidence"]),
    requestId: z.uuid(),
    threadId: z.uuid(),
    revision: z.number().int().positive(),
    note,
  }),
]);

export type FeedbackContext = {
  key: string;
  title: string;
  project: string;
  url: string;
  environment: string;
  build: string;
  target: FeedbackTarget | {
    type: "research";
    source?: "agent";
    report: string;
    decision?: ResearchDecisionReference;
  };
  incident: boolean;
  annotation?: string;
};

export const agentOutcomeLabels = {
  "agent-decision": "Agent decision",
  "amend-decision": "Amended agent decision",
  "withdraw-decision": "Withdrawn agent decision",
} as const;

export type AgentOutcomeKind = keyof typeof agentOutcomeLabels;
export function isAgentOutcomeKind(kind: string): kind is AgentOutcomeKind {
  return Object.hasOwn(agentOutcomeLabels, kind);
}

export type AgentOutcome = {
  id: string;
  threadId: string;
  revision: number;
  actor: string;
  kind: AgentOutcomeKind;
  note: string;
  rationale: string;
  evidence: string[];
};

export type FeedbackEvent = {
  id: string;
  threadId: string;
  revision: number;
  kind: string;
  actor: string;
  actorId: string;
  isOwner: boolean;
  note: string;
  createdAt: string;
  context: FeedbackContext | { run?: ProjectRun; proposal?: string; evidence?: string[]; rationale?: string; outcomeId?: string; supersedes?: string };
};

export type FeedbackThread = {
  run?: ProjectRun;
  id: string;
  context: FeedbackContext;
  state: "open" | "closed";
  next: "agent" | "owner" | null;
  awaiting: "attempt" | "question" | null;
  events: FeedbackEvent[];
};

export type InboxReviewThread = {
  id: string;
  title: string;
  project: string;
  updatedAt: string;
  revision: number;
  needsReview: number | null;
};

export type InboxProjectRequestChange = InboxReviewThread & {
  change: "resolve-evidence" | "reopen-evidence";
};
export type InboxProjectRequestChanges = {
  items: InboxProjectRequestChange[];
  hasMore: boolean;
};

export type InboxReviewList = {
  items: InboxReviewThread[];
  hasMore: boolean;
};

export type InboxReviewThreads = {
  review: InboxReviewList | null;
  incidents: InboxReviewList | null;
  projectRequests?: InboxReviewList | null;
  research?: InboxReviewList | null;
};
export type InboxReleaseHistory = NonNullable<CommandCentreRepo["receiptHistory"]>;
type InboxReleaseReceipt = Extract<InboxReleaseHistory, { state: "ok" }>["items"][number];
export type InboxReviewSnapshot = InboxReviewThreads & {
  history: InboxReleaseHistory;
  projectRequestChanges?: InboxProjectRequestChanges;
};
export type InboxReviewRecord = {
  id: string;
  savedAt: string;
  acknowledgedAt: string | null;
  build: string;
  scheduledFor: string | null;
};
export type SavedInboxReview = InboxReviewRecord & { snapshot: InboxReviewSnapshot };
export type InboxReviewComparison = {
  previous: Pick<InboxReviewRecord, "id" | "savedAt">;
  threads: (InboxReviewThread & { previousRevision: number })[];
  threadsLimited: boolean;
  researchChanges: InboxReviewList | null;
  projectRequestChanges: InboxProjectRequestChanges | null;
  receipts: ({
    kind: "posted" | "verification-confirmed";
    receipt: InboxReleaseReceipt;
  } | {
    kind: "verification-revised";
    receipt: InboxReleaseReceipt;
    previousReceipt: Pick<InboxReleaseReceipt, "url" | "stage" | "verificationScope">;
  })[] | null;
  receiptReadIncomplete: boolean;
};

export type InboxReviewSchedule = {
  revision: number;
  enabled: 0 | 1;
  dueAt: string | null;
  retryAt: string | null;
  attempts: number;
  lastAttemptAt: string | null;
  lastState: "prepared" | "sources-unavailable" | null;
  lastReviewId: string | null;
  lastPreparedAt: string | null;
};

export const inboxReviewMutation = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("save-weekly-review"), requestId: z.uuid() }),
  z.strictObject({ action: z.literal("acknowledge-weekly-review"), requestId: z.uuid(), review: z.uuid() }),
]);

const scheduleRevision = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER - 1);
export const inboxScheduleMutation = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("set-weekly-schedule"), requestId: z.uuid(), revision: scheduleRevision, enabled: z.boolean() }),
  z.strictObject({ action: z.literal("retry-weekly-schedule"), requestId: z.uuid(), revision: scheduleRevision }),
]);

export function inboxReviewHref(id: string) {
  return feedbackInbox + "?weeklyReview=" + encodeURIComponent(id) + "#owner-feedback";
}
