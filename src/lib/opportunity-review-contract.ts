import { z } from "zod";

export const reviewFields = {
  summary: "Summary",
  terms: "Cost or funding",
  eligibility: "Eligibility",
  status: "Status",
  closesAt: "Closing time",
  lastDay: "Last day without a closing time",
} as const;
export const reviewStatuses = [
  "open",
  "ongoing",
  "upcoming",
  "watch",
  "paused",
  "closed",
  "withdrawn",
] as const;
const singleLine = z
  .string()
  .trim()
  .min(1)
  .max(400)
  .regex(/^[^\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+$/);
const prior = z
  .string()
  .regex(/^opp-[a-f0-9]{48}$/)
  .optional();
export const correctionInput = z
  .object({
    listing: z.string().regex(/^[a-z0-9-]{1,96}$/),
    revision: z.string().regex(/^[a-f0-9]{64}$/),
    field: z.enum(
      Object.keys(reviewFields) as [
        keyof typeof reviewFields,
        ...(keyof typeof reviewFields)[],
      ],
    ),
    proposed: singleLine,
    evidence: singleLine,
    observedOn: z.iso.date(),
    confidence: z.enum(["confirmed", "uncertain", "disputed"]),
    prior,
  })
  .strict();
export const opportunityReviewInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), prior }).strict(),
  z
    .object({ action: z.literal("queue"), correction: correctionInput })
    .strict(),
]);
// MCP discovery requires a top-level object. The route also validates the
// action-specific shape before reading an earlier question or writing a brief.
export const opportunityToolInput = z
  .object({
    action: z.enum(["list", "queue"]),
    prior,
    correction: correctionInput.optional(),
  })
  .strict()
  .refine(
    (value) => opportunityReviewInput.safeParse(value).success,
    "Supply a correction only when queueing.",
  );
export type Correction = z.infer<typeof correctionInput>;
export type OpportunityReviewInput = z.infer<typeof opportunityReviewInput>;
export type ReviewListing = {
  id: string;
  title: string;
  source: string;
  revision: string;
  verifiedOn: string;
  status: string;
  needsRecheck: boolean;
  fields: Record<Correction["field"], string>;
};
export type ReviewQueue = {
  items: ReviewListing[];
  prior?: Correction;
  today: string;
};
export type CorrectionRecord = Correction & {
  before: string;
  source: string;
  verifiedOn: string;
};

export function availableField(item: ReviewListing, key: string) {
  return (
    !(key === "lastDay" && item.fields.closesAt) &&
    !(key === "closesAt" && item.fields.lastDay)
  );
}

export function correctionProblem(
  current: ReviewListing,
  input: Correction,
  today: string,
) {
  const { field, proposed, observedOn } = input;
  if (!availableField(current, field))
    return "The recorded deadline changed format. Choose the available field and compare it again.";
  const before = current.fields[field];
  if (observedOn < current.verifiedOn || observedOn > today)
    return "Use a source check on or after the previous check and no later than today in Melbourne.";
  if (
    before.trim() === proposed ||
    (field === "status" && current.status === proposed)
  )
    return "Enter a different value. A repeat check needs no decision.";
  if (field === "status" && !z.enum(reviewStatuses).safeParse(proposed).success)
    return "Choose a listed status.";
  if (
    field === "closesAt" &&
    (!z.iso.datetime({ offset: true }).safeParse(proposed).success ||
      !Number.isFinite(Date.parse(proposed)) ||
      Date.parse(before) === Date.parse(proposed))
  )
    return "Use a different closing time with a UTC offset, for example 2027-01-31T17:00:00+11:00.";
  if (field === "lastDay" && !z.iso.date().safeParse(proposed).success)
    return "Use a calendar date only when no exact closing time is listed.";
  return null;
}
