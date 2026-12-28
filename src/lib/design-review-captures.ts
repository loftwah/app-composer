import { audienceCaptures } from "../data/audience-reading.ts";
import { openingDecisionEvidence } from "../data/decision-opening-evidence.ts";
import { portfolioDesignReviews } from "../data/portfolio-design-reviews.ts";
import { shareDesignReview } from "../data/share-design-review.ts";

import { maestroBrandCaptureDigests } from "../data/maestro-brand-decisions.ts";

const inlineCaptures = new Set(
  [
    ...Object.values(audienceCaptures),
    ...maestroBrandCaptureDigests,
    ...shareDesignReview.options.map((option) => option.capture.digest),
    ...Object.values(openingDecisionEvidence).flatMap((evidence) =>
      evidence.map(({ digest }) => digest),
    ),
  ],
);

const storedCaptures = new Set(
  portfolioDesignReviews.flatMap((decision) =>
    decision.options.map((option) => option.capture.digest),
  ),
);

export function storedDesignCapture(digest: string) {
  return storedCaptures.has(digest) ? `design-review/v1/${digest}.webp` : undefined;
}

export function hasDesignCapture(digest: string) {
  return inlineCaptures.has(digest) || storedCaptures.has(digest);
}
