import { z } from "zod";
import { normalizeShareAssetId } from "./share-catalogue-asset.ts";
import { artworkBrowseParams } from "./share-gallery.ts";
import { eventTrayDiagrams } from "./event-tray-diagrams.ts";

const id = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/);
const text = (limit: number) => z.string().trim().min(1).max(limit);
const source = z
  .object({
    label: text(120),
    url: z.url({ protocol: /^https$/ }).max(2048),
  })
  .strict();

export const adminDecisions =
  "/_emdash/admin/plugins/composer-decisions/review";
export function decisionArtworkReturn(params: URLSearchParams) {
  const values = params.getAll("fromArtwork");
  const assetId = values.length === 1 ? normalizeShareAssetId(values[0]) : null;
  if (!assetId) return null;
  const browse = params.getAll("artworkBrowse");
  const filters = browse.length === 1 ? artworkBrowseParams(new URLSearchParams(browse[0])) : null;
  return `/share/artwork/${assetId}` + (filters?.size ? `?${filters}` : "");
}

export function isStudioComparisonSource(value: string) {
  const match = /^https:\/\/media\.loftwah\.com\/studio#\/p\/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\/library\/compare\/(asset_[0-9a-f]{32})\/(asset_[0-9a-f]{32})$/.exec(value);
  return match !== null && match[0] === value && match[1] !== match[2];
}

export function decisionResponseUrl(id: string, revision: number) {
  const query = new URLSearchParams({ id, revision: String(revision) });
  return `${adminDecisions}?${query}`;
}

export function decisionResponseRevision(params: URLSearchParams) {
  const values = params.getAll("revision");
  if (values.length !== 1 || !/^[1-9]\d*$/.test(values[0])) return null;
  const revision = Number(values[0]);
  return Number.isSafeInteger(revision + 1) ? revision : null;
}

export const decisionPreview = (id: string) =>
  `/_emdash/api/decision-art/${id}`;
export const designCaptureUrl = (digest: string) =>
  decisionPreview(`capture-${digest}`);

export const maxDecisionImageBytes = 512 * 1024;
export const decisionImageTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const decisionImageUrl = (id: string, revision: number) =>
  `/_emdash/api/decision-image/${id}/${revision}`;

export const readDecisions = z
  .object({
    id: id.optional(),
    beforeRevision: z.number().int().positive().optional(),
  })
  .strict()
  .refine((input) => !input.beforeRevision || !!input.id);

export const decisionCategories = [
  "Product direction",
  "Creative review",
  "Workflow",
  "Discovery",
  "Working preferences",
] as const;

export const decisionReactionLabels = {
  useful: "Useful question",
  "needs-work": "Question needs work",
} as const;
export type DecisionReaction = keyof typeof decisionReactionLabels;

export const decisionMediaUrl = z
  .url({ protocol: /^https$/ })
  .max(2048)
  .refine((value) => {
    const url = URL.parse(value);
    return !!url && !url.username && !url.password;
  }, "Use an HTTPS link without credentials.");

const image = z
  .object({
    name: text(160),
    type: z.enum(decisionImageTypes),
    data: z
      .string()
      .min(12)
      .max(4 * Math.ceil(maxDecisionImageBytes / 3)),
  })
  .strict();
export const saveDecision = z
  .object({
    id,
    revision: z.number().int().nonnegative(),
    briefRevision: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    selected: z.array(id).max(5),
    note: z.string().trim().max(4000),
    reaction: z.enum(["useful", "needs-work"]).nullable().optional(),
    recommendationToken: z.string().max(120).optional(),
    media: z.array(decisionMediaUrl).max(4).optional(),
    image: image.nullable().optional(),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (new Set(input.selected).size !== input.selected.length)
      ctx.addIssue({
        code: "custom",
        message: "Select each option only once.",
      });
  });

const designCapture = z
  .object({
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    alt: text(300),
  })
  .strict();

const option = z
  .object({
    id,
    title: text(100),
    pitch: text(400),
    outcome: text(400),
    pro: text(300),
    con: text(300),
    preview: z.enum(["press", "signal", "parts"]).optional(),
    diagram: z.enum(Object.keys(eventTrayDiagrams) as [keyof typeof eventTrayDiagrams, ...(keyof typeof eventTrayDiagrams)[]]).optional(),
    capture: designCapture.optional(),
  })
  .strict();
const reviewCopy = z.object({
  title: text(100).describe("Name the actual choice, using words the reviewer knows."),
  explanation: text(320).describe("In one or two plain sentences, say what is being decided and why it matters now."),
}).strict();

const fields = {
  project: text(80),
  question: text(180),
  context: text(800),
  reviewCopy: reviewCopy.optional(),
  maxSelections: z.number().int().min(1).max(5),
  sources: z.array(source).min(1).max(8),
};
export const newDecision = z
  .object({
    ...fields,
    category: z.enum(decisionCategories).optional(),
    tags: z.array(text(32)).max(5).optional(),
    followUpTo: id.optional(),
    allowAll: z.boolean().optional(),
    baseline: id.optional(),
    requestId: z
      .uuid()
      .regex(/^[a-f0-9-]+$/)
      .describe("Client UUID kept unchanged when retrying this brief."),
    options: z
      .array(option.omit({ preview: true }))
      .min(2)
      .max(9),
    blindReview: z.literal(true).optional(),
    recommendation: z
      .object({
        choice: id,
        confidence: z.number().min(0).max(1),
        basis: text(600),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((input, ctx) => {
    const ids = new Set(input.options.map((option) => option.id));
    const captureCount = input.options.filter(
      (option) => option.capture,
    ).length;
    if (
      input.baseline
        ? input.options.length !== 9 ||
          captureCount !== 9 ||
          new Set(input.options.map((option) => option.capture?.digest))
            .size !== 9 ||
          !ids.has(input.baseline)
        : captureCount > 0 || input.options.length > 5
    )
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message:
          "A design review requires a baseline and eight distinct versioned captures.",
      });
    if (
      ids.size !== input.options.length ||
      ids.has("all-of-the-above") ||
      ids.has("none-of-the-above") ||
      additionalChoices.some((choice) => ids.has(choice.id)) ||
      input.maxSelections > ids.size
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Use distinct option IDs and a valid selection limit.",
      });
    const hasListedRecommendation = input.recommendation && ids.has(input.recommendation.choice);
    if (input.blindReview ? input.recommendation !== undefined : !hasListedRecommendation)
      ctx.addIssue({
        code: "custom",
        path: ["recommendation"],
        message: input.blindReview ? "Leave the recommendation out of a blind review." : "Recommend one of the listed options.",
      });
  });

export type Decision = {
  correction?: import("./opportunity-review-contract.ts").CorrectionRecord;
  id: string;
  archived?: boolean;
  category?: (typeof decisionCategories)[number];
  tags?: string[];
  followUpTo?: string;
  allowAll?: boolean;
  baseline?: string;
  blindReview?: true;
  interview?: string;
  subject?: { assetId: string; revision: string; thumbnailUrl?: string };
  project: string;
  question: string;
  context: string;
  reviewCopy?: z.infer<typeof reviewCopy>;
  maxSelections: number;
  sources: z.infer<typeof source>[];
  options: (z.infer<typeof option> & { weight?: number })[];
  recommendationReview?: {
    status: "supported" | "owner-judgement" | "weak-evidence" | "stale";
    evaluatedAt: string;
    token?: string;
  };
  recommendation?: {
    choice: string;
    confidence: number;
    basis: string;
    method: "clef" | "submitted";
  };
};

export const allDecisionChoices = "all-of-the-above";
export const noDecisionChoice = "none-of-the-above";
export const rejectDecisionChoice = "reject-the-premise";
export const deferDecisionChoice = "defer-this-question";
export const delegateDecisionChoice = "delegate-this-question";

const additionalChoices = [
  { id: rejectDecisionChoice, title: "Reject the premise" },
  { id: deferDecisionChoice, title: "Defer this question" },
  { id: delegateDecisionChoice, title: "Delegate this question" },
];

export function specialDecisionChoices(decision: Decision) {
  return [
    ...(decision.options.length > 1 &&
    (decision.allowAll ?? decision.maxSelections > 1)
      ? [{ id: allDecisionChoices, title: "All of the above" }]
      : []),
    ...(decision.options.some((option) => option.id === "none")
      ? []
      : [{ id: noDecisionChoice, title: "None of the above" }]),
    ...additionalChoices.filter(
      (choice) => !decision.options.some((option) => option.id === choice.id),
    ),
  ];
}

export function decisionChoiceTitle(decision: Decision, id: string) {
  return (
    decision.options.find((option) => option.id === id)?.title ??
    specialDecisionChoices(decision).find((option) => option.id === id)
      ?.title ??
    id
  );
}

export type DecisionImage = {
  name: string;
  revision: number;
};
export type DecisionResponse = {
  selected: string[];
  note: string;
  revision: number;
  savedAt: string;
  media: string[];
  reaction: DecisionReaction | null;
  image: DecisionImage | null;
};

export type DecisionReadiness =
  | "ready"
  | "unassessed"
  | "needs-evidence"
  | "needs-reframing"
  | "already-answered"
  | "superseded"
  | "deferred";

export type DecisionInterpretation = {
  version: string;
  responseRevision: number;
  kind:
    | "supports-choice"
    | "rejects-premise"
    | "mixed"
    | "unclear"
    | "deferred"
    | "delegated";
  accepted: string[];
  rejected: string[];
  unresolved: string[];
  evidence: {
    decisionId: string;
    responseRevision: number;
    selected: string[];
    reaction: DecisionReaction | null;
    noteExcerpts: string[];
    referenceCount: number;
    prior?: { decisionId: string; responseRevision: number };
  };
  reason: string;
  confidence: "explicit" | "inferred" | "uncertain";
};

export const decisionPriorityFactors = {
  mission: { label: "Mission contribution", weight: 30 },
  impact: { label: "Evidenced owner or user impact", weight: 25 },
  unblocks: { label: "Ready work unblocked", weight: 20 },
  information: { label: "How much an answer changes the action", weight: 15 },
  timing: { label: "Time sensitivity", weight: 10 },
} as const;

export type DecisionPriority = {
  version: string;
  briefKey: string;
  score: number;
  factors: Record<keyof typeof decisionPriorityFactors, number>;
  rationale: string;
  source: { label: string; url: string };
  ownerEffort: number;
  implementationEffort: number;
};

export type DecisionReview = {
  readiness: DecisionReadiness;
  reason: string;
  nextActor: "owner" | "agent" | "none";
  source?: DecisionPriority["source"];
  priority?: DecisionPriority;
};

export type DecisionSummary = Pick<
  Decision,
  "id" | "project" | "question" | "reviewCopy" | "archived" | "interview" | "category" | "tags"
> &
  DecisionReview & {
    status: "open" | "context" | "selected";
    hasArtwork: boolean;
    optionTitles: string[];
  };

export function isQueuedDecision(entry: DecisionSummary) {
  return !entry.archived && !entry.interview && entry.status === "open" &&
    entry.nextActor === "owner" &&
    (entry.readiness === "ready" || entry.readiness === "unassessed");
}

export type LinkedDecision = Pick<Decision, "id" | "question" | "reviewCopy"> & {
  url: string;
};

export async function findSavedDecisionResponse(
  detail: Pick<DecisionDetail, "response" | "earlier" | "historyHasMore">,
  revision: number,
  readEarlier: (beforeRevision: number) => Promise<DecisionResponse[]>,
): Promise<DecisionResponse | null> {
  if (detail.response?.revision === revision) return detail.response;
  const saved = detail.earlier.find((response) => response.revision === revision);
  if (saved) return saved;
  if (!detail.historyHasMore || revision >= (detail.response?.revision ?? 0)) return null;
  const history = await readEarlier(revision + 1);
  return history.find((response) => response.revision === revision) ?? null;
}

export type DecisionDetail = {
  decision: Decision;
  artworkPreview?: { thumbnailUrl: string; alt: string; url: string };
  identityComparison?: ReturnType<typeof import("./maestro-identity.ts").identityEvidence>;
  designComparison?: ReturnType<typeof import("./share-design-comparison.ts").designEvidence>;
  openingEvidence?: { digest: string; title: string; alt: string }[];
  relatedWork?: { issue: string; result: string; title: string };
  briefRevision: string;
  review: DecisionReview;
  interpretation: DecisionInterpretation | null;
  response: DecisionResponse | null;
  earlier: DecisionResponse[];
  historyHasMore: boolean;
  previousBrief?: LinkedDecision & {
    decision: Decision;
    response: DecisionResponse | null;
  };
  followUps: LinkedDecision[];
  url: string;
};
