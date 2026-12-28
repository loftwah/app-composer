import { PluginRouteError } from "emdash";

import {
  opportunities,
  opportunityStatus,
  staleOpportunity,
  type Opportunity,
} from "./opportunities.ts";
import {
  reviewFields,
  correctionProblem,
  type Correction,
  type ReviewListing,
  type CorrectionRecord,
} from "./opportunity-review-contract.ts";
import type { Decision } from "./portfolio-decision-contract.ts";

const localDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Australia/Melbourne",
});
async function digest(value: unknown) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
async function listing(row: Opportunity, now: number): Promise<ReviewListing> {
  const status = opportunityStatus(row, now);
  const needsRecheck = staleOpportunity(row, now);
  return {
    id: row.id,
    title: row.title,
    source: row.source,
    verifiedOn: row.verifiedOn,
    revision: await digest([row, status, needsRecheck]),
    status,
    needsRecheck,
    fields: {
      summary: row.summary,
      terms: row.terms,
      eligibility: row.eligibility,
      status: row.status,
      closesAt: row.closesAt ?? "",
      lastDay: row.lastDay ?? "",
    },
  };
}
export async function reviewListings(now = Date.now()) {
  return {
    today: localDay.format(now),
    items: await Promise.all(opportunities().map((row) => listing(row, now))),
  };
}
export async function requireCurrentListing(
  input: Correction,
  now = Date.now(),
) {
  const item = opportunities().find((row) => row.id === input.listing);
  const active = item && (await listing(item, now));
  if (!active || active.revision !== input.revision)
    throw new PluginRouteError(
      "LISTING_CHANGED",
      "This listing changed. Reopen the correction and compare the current source.",
      409,
    );
  return active;
}
export async function correctionDecision(
  input: Correction,
  now = Date.now(),
): Promise<Decision> {
  const current = await requireCurrentListing(input, now);
  const { field, proposed, observedOn, confidence, evidence } = input;
  const before = current.fields[field];
  const problem = correctionProblem(current, input, localDay.format(now));
  if (problem) throw new PluginRouteError("INVALID_CORRECTION", problem, 400);
  const correction: CorrectionRecord = {
    ...input,
    before,
    source: current.source,
    verifiedOn: current.verifiedOn,
  };
  const name = reviewFields[field];
  return {
    id: "opp-" + (await digest(correction)).slice(0, 48),
    correction,
    project: "Australian AI opportunities",
    category: "Discovery",
    tags: ["opportunity", field],
    ...(input.prior ? { followUpTo: input.prior } : {}),
    question:
      "Should we change " + name.toLowerCase() + " for " + current.title + "?",
    context:
      "Evidence reported on " +
      observedOn +
      " (" +
      confidence +
      "). " +
      evidence +
      " The directory’s previous source check was " +
      current.verifiedOn +
      ".",
    maxSelections: 1,
    blindReview: true,
    sources: [
      { label: "Check the organiser’s source", url: current.source },
      {
        label: "Open the current listing",
        url: "https://composer.loftwah.com/opportunities/" + current.id,
      },
    ],
    options: [
      ...(confidence === "confirmed"
        ? [
            {
              id: "approve",
              title: "Approve the correction",
              pitch: "Send this wording for a separate editorial release.",
            },
          ]
        : []),
      {
        id: "return",
        title: "Return for evidence",
        pitch: "Use the note to say what needs checking.",
      },
      {
        id: "reject",
        title: "Reject the correction",
        pitch: "Leave the public record alone.",
      },
    ].map((option) => ({
      ...option,
      outcome: "Record a private review only.",
      pro: "",
      con: "",
    })),
  };
}
