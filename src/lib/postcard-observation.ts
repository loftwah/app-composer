// Portable public derivative. No platform imports or credentials required.
export const postcardJourney = {
  format: "composer.journey-observation/v1",
  definition: "creator-hub.postcard-form/v1",
  site: "creator-hub",
  app: "guestbook",
  environment: "production",
  url: "https://creator-hub-guestbook.loftwah.com/contribute",
  method: "synthetic-http-get",
} as const;

const outcomes = {
  "form-present": {
    outcome: "passed",
    label: "Postcard form served",
    next: "Open the public form to inspect it in a browser.",
  },
  "form-missing": {
    outcome: "failed",
    label: "Postcard form missing from the page",
    next: "Check that guest postcards are enabled, then open the public form.",
  },
  "route-failed": {
    outcome: "failed",
    label: "Postcard page returned an error",
    next: "Open the public form and check the Guestbook deployment.",
  },
  "response-unverified": {
    outcome: "unavailable",
    label: "Could not verify the postcard form",
    next: "Open the public form in a browser and run the check again.",
  },
} as const;

type Reason = keyof typeof outcomes;

export type PostcardObservation = typeof postcardJourney & {
  checkedAt: string;
  contentSha256?: string;
  reason: Reason;
} & (typeof outcomes)[Reason];

export function observation(reason: Reason, checkedAt: string, contentSha256?: string): PostcardObservation {
  return {
    ...postcardJourney,
    checkedAt,
    ...(contentSha256 ? { contentSha256 } : {}),
    reason,
    ...outcomes[reason],
  };
}

// Check the exact fixed scope before making the downloadable derivative. No
// page contents, credential-bearing fields or extra metadata are copied.
export function readPostcardObservation(value: unknown): PostcardObservation {
  if (!value || typeof value !== "object")
    throw Error("The postcard check returned no observation.");
  const raw = value as Record<string, unknown>;
  const { reason, checkedAt } = raw;
  if (
    !Object.entries(postcardJourney).every(
      ([key, expected]) => raw[key] === expected,
    ) ||
    typeof reason !== "string" ||
    !Object.hasOwn(outcomes, reason) ||
    typeof checkedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(checkedAt) ||
    !Number.isFinite(Date.parse(checkedAt)) ||
    new Date(checkedAt).toISOString() !== checkedAt ||
    raw.outcome !== outcomes[reason as Reason].outcome
  )
    throw Error("The postcard check returned an unconfirmed observation.");
  const digest = raw.contentSha256;
  if (digest !== undefined && (typeof digest !== "string" || !/^[0-9a-f]{64}$/.test(digest) || !["form-present", "form-missing"].includes(reason)))
    throw Error("Unexpected page fingerprint.");
  return observation(reason as Reason, checkedAt, digest as string | undefined);
}

// Offline consumers must establish provenance separately. A plausible JSON
// object is not evidence that the publisher ran a check.
export function reviewPostcardExport(value: unknown, now = Date.now()) {
  const sample = readPostcardObservation(value);
  const raw = value as Record<string, unknown>;
  if (Array.isArray(raw) || Object.keys(raw).length !== Object.keys(sample).length ||
    Object.entries(sample).some(([key, expected]) => !Object.hasOwn(raw, key) || raw[key] !== expected))
    throw Error("Only the exact public observation may be reviewed.");
  const age = now - Date.parse(sample.checkedAt);
  const coverage = sample.outcome === "unavailable" ? 0 : 1;
  const fresh = Number.isFinite(age) && age >= 0 && age < 15 * 60_000;
  const state = !fresh || !coverage || (sample.outcome === "passed" && !sample.contentSha256)
    ? "unknown" : sample.outcome;
  const next = !fresh || (state === "unknown" && coverage)
    ? "Run a fresh check against the current page." : sample.next;
  const result = state === "unknown" ? "Not enough current evidence" : sample.label;
  const brief = [
    "Creator Hub · Guestbook · production · " + sample.definition,
    sample.url + " · " + sample.checkedAt,
    "Public page SHA-256: " + (sample.contentSha256 ?? "unavailable"),
    result + ". " + next,
    coverage + " of 1 on-demand checks completed. One public GET. No submission, moderation, customer traffic or uptime measured.",
  ].join("\n");
  return { state, next, result, coverage, brief };
}
