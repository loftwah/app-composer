import { z } from "zod";
import type { WritingBrief } from "./writing-desk.ts";

const https = z.url({ protocol: /^https$/ });
const listing = z.object({
  id: z.string(),
  url: https,
  title: z.string(),
  source: https,
  eligibility: z.string(),
  terms: z.string(),
  verifiedOn: z.iso.date(),
  needsRecheck: z.literal(false),
  status: z.enum(["open", "ongoing", "upcoming"]),
  proof: z.object({
    required: z.string(), evidence: z.string(), missing: z.string(),
    experiment: z.string(), next: z.string(),
  }),
});
type Listing = z.infer<typeof listing>;

// The public feed applies expiry and recheck rules. Never import source-check
// metadata or distribute the underlying editorial file with the admin bundle.
export function opportunitySources(feed: unknown) {
  return z.object({ items: z.array(z.unknown()) }).parse(feed).items.flatMap((value) => {
    const result = listing.safeParse(value);
    return result.success ? [result.data] : [];
  });
}

export function opportunityBrief(item: Listing): WritingBrief {
  return {
    project: "Australian AI opportunities",
    audience: "People checking whether they can take part",
    format: "article",
    mode: "source-led",
    outcome: item.proof.next,
    evidence: `[Directory entry](${item.url})\n[Primary source](${item.source})\nSource checked ${item.verifiedOn}`,
    text: [
      item.title, item.eligibility, item.terms, item.proof.required,
      item.proof.evidence, item.proof.missing, item.proof.experiment, item.proof.next,
    ].join("\n\n"),
  };
}
