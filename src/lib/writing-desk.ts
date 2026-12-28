import { z } from "zod";

export const writingDeskId = "composer-writing";
export const writingDeskScope = `mcp:tools:${writingDeskId}`;
export const writingDeskRoute = `/_emdash/api/plugins/${writingDeskId}`;
export const writingDeskPage = `/_emdash/admin/plugins/${writingDeskId}/desk`;

export const creatorDeskProject = "Depot Educator Lab";
export const creatorDeskPage = `/_emdash/admin/plugins/${writingDeskId}/creator`;
export const editorialStages = ["lead", "test", "produce", "learn", "park"] as const;
export const editorialAngles = ["independent", "field-test", "walkthrough"] as const;

export const writingFormats = [
  "article", "tutorial", "reference", "interface", "accessibility", "release",
  "landing", "case-study", "script", "podcast", "caption", "visual-brief",
  "social", "email", "support", "meeting", "proposal", "game", "music", "creative", "other",
] as const;
export const writingModes = ["source-led", "personal-draft", "author-excerpts"] as const;
export const writingLanes = ["signal review", "Pangram text scan", "Media Studio generation", "X API"] as const;

export const writingBrief = z.strictObject({
  project: z.string().trim().min(1).max(120),
  audience: z.string().trim().min(1).max(160),
  outcome: z.string().trim().min(1).max(500),
  format: z.enum(writingFormats),
  editorialStage: z.enum(editorialStages).optional(),
  editorialAngle: z.enum(editorialAngles).optional(),
  editorialTest: z.string().trim().max(1000).optional(),
  editorialRelease: z.strictObject({
    placement: z.string().trim().max(500).optional(),
    disclosure: z.string().trim().max(500).optional(),
    callToAction: z.string().trim().max(500).optional(),
    activation: z.string().trim().max(500).optional(),
    handoff: z.string().trim().max(500).optional(),
    receipt: z.string().trim().max(1000).optional(),
    day7: z.string().trim().max(1000).optional(),
    day30: z.string().trim().max(1000).optional(),
  }).optional(),
  mode: z.enum(writingModes),
  evidence: z.string().trim().max(2000),
  text: z.string().max(12000),
});
export type WritingBrief = z.infer<typeof writingBrief>;

export function writingDraftLinks(text: string) {
  const links = new Map<string, string>();
  for (const [, label, destination] of text.matchAll(/(?<!!)\[([^\[\]\r\n]+)\]\((https:\/\/[^\s<>()]+)\)/gi)) {
    const url = URL.parse(destination);
    if (!label.trim() || url?.protocol !== "https:" || url.username || url.password || links.has(url.href)) continue;
    links.set(url.href, label.trim());
  }
  return [...links].map(([href, label]) => ({ href, label }));
}


export const writingList = z.strictObject({
  project: z.string().trim().min(1).max(120).optional(),
  cursor: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z:[0-9a-f-]{36}$/i).optional(),
});
const postHosts = new Set(["x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]);
export function writingXReference(value: string) {
  const url = URL.parse(value);
  if (url?.protocol !== "https:" || !postHosts.has(url.hostname) || url.port || url.username || url.password)
    return null;
  const match = /^\/([a-z0-9_]{1,15}|i\/web)\/status\/([1-9]\d{0,19})\/?$/i.exec(url.pathname);
  if (!match) return null;
  const [, author, postId] = match;
  return { postId, url: `https://x.com/${author.toLowerCase()}/status/${postId}` };
}

export const writingCapture = z.strictObject({
  url: z.string().trim().max(512).refine((value) => writingXReference(value) !== null, "Paste the direct HTTPS link to an X post."),
  observed: z.string().trim().min(1).max(400),
  hypothesis: z.string().trim().max(400).optional(),
});

export const writingRead = z.strictObject({ id: z.uuid() });
export const writingSave = z.strictObject({
  id: z.uuid(),
  requestId: z.uuid(),
  revision: z.number().int().nonnegative(),
  brief: writingBrief,
});
export const writingReview = z.strictObject({ id: z.uuid(), revision: z.number().int().positive() });

export interface WritingRecord {
  id: string;
  brief: WritingBrief;
  revision: number;
  reviewed: boolean;
  updatedAt: string;
}
export type WritingSummary = Omit<WritingRecord, "brief"> & Pick<WritingBrief, "project" | "format" | "outcome" | "editorialStage" | "editorialAngle">;
export interface WritingDeskList {
  items: WritingSummary[];
  cursor?: string;
}

export function filterWritingDrafts(items: WritingSummary[], query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  if (!terms[0]) return items;
  return items.filter((item) => {
    const fields = [item.project, item.outcome, item.format, item.reviewed ? "reviewed" : "in progress"];
    const summary = fields.join(" ").toLowerCase();
    return terms.every((term) => summary.includes(term));
  });
}

export const writingPlan = z.strictObject({
  lane: z.enum(writingLanes),
  words: z.number().int().min(0).max(100_000).optional(),
  mode: z.enum(["manual", "delegation-proposal"]).default("manual"),
  capCents: z.number().int().min(1).max(10_000).optional(),
});
export type WritingPlanInput = z.input<typeof writingPlan>;

const directions = {
  "signal review": "Read official platform changes and existing approved measurements. Save useful findings to the private log.",
  "Pangram text scan": "Freeze the exact cleared final prose and run the existing editorial scanner in plan mode. The approved runner can apply the scan against prepaid credits with a US-cent cap.",
  "Media Studio generation": "Open Media Studio. Select the exact provider, operation and input, then obtain the quote and approval there.",
  "X API": "Use Share Calendar's manual X export while API scope, endpoint prices and the provider spending limit are being checked.",
} as const;

export function prepareWritingRun(raw: WritingPlanInput) {
  const input = writingPlan.parse(raw);
  const paid = input.lane !== "signal review";
  const estimateCents = input.lane === "Pangram text scan" && input.words && input.words >= 50 && input.words <= 5000
    ? Math.ceil(input.words / 100) * 5
    : paid ? null : 0;
  const requirements = paid
    ? ["Verify provider scope, input revision and current price.",
       "Approve the exact operation, hard budget and expiry. Keep auto-refill off.",
       "Retain the receipt, reconcile uncertain responses and stop at the cap."]
    : ["Use only public sources and existing approved observations."];
  const canHandOff = input.mode === "delegation-proposal" &&
    (input.lane === "signal review" || (
      input.lane === "Pangram text scan" &&
      estimateCents !== null && input.capCents !== undefined && input.capCents >= estimateCents
    ));
  return {
    version: 1,
    lane: input.lane,
    mode: input.mode,
    estimateCents,
    capCents: paid ? input.capCents ?? null : null,
    state: canHandOff ? "handoff" as const : "manual" as const,
    configuredAutomation: false,
    approvalGranted: false,
    providerCalled: false,
    ...(input.lane === "Pangram text scan" && { planner: "node benchmarks/authorship/editorial-scan.mjs MANIFEST.json" }),
    direction: directions[input.lane],
    requirements,
  };
}
