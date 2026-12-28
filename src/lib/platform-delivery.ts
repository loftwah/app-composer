// The release unit is a Guestbook configuration, never an uploaded program.
// Keep execution evidence in the existing request and event journal.
import {
  platformDigest,
  platformPlan,
  type PlatformProfile,
  type PlatformRequest,
  type PolicyDecision,
} from "./platform-contract.ts";
import {
  configurationDigest,
  effectiveGuestbookConfiguration,
} from "./resource-client.ts";

type Target = Parameters<typeof platformPlan>[2];

export async function deliveryPlan(
  request: PlatformRequest,
  profile: PlatformProfile | null,
  target: Target,
  workspace: string,
  requester: string,
  id: string,
  candidate: string,
) {
  const plan = platformPlan(request, profile, target);
  const values = effectiveGuestbookConfiguration(
    plan.spec.appSettings.guestbook,
  );
  const artifact = await configurationDigest(values);
  const checks = {
    exactTitle: values.title === request.name,
    scopedAccess: values.guestAccess === (request.contributions ?? "closed"),
    localRecipe:
      plan.spec.delivery?.profile === "local" && !plan.spec.delivery.runner,
    preview: plan.spec.deployment.mode === "preview",
  };
  // A narrow text safety check, not a vulnerability assessment of Worker code.
  const scan = {
    visibleTitle:
      !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(
        values.title,
      ),
    plainText: !/<\/?[a-z][^>]*>/iu.test(values.title),
  };
  const [subject, policy, tests, inspection] = await Promise.all([
    platformDigest({ workspace, requester, id }),
    platformDigest({
      profile,
      job: "scoped-guestbook/1",
      source: sourceProvenance(plan.source.commit),
    }),
    platformDigest({ artifact, checks, suite: "configuration/1" }),
    platformDigest({ artifact, scan, suite: "title/1" }),
  ]);
  return {
    ...plan,
    delivery: {
      candidate,
      subject,
      policy,
      artifact,
      tests,
      inspection,
      passed:
        Object.values(checks).every(Boolean) &&
        Object.values(scan).every(Boolean),
    },
  };
}

export function checkCandidate(
  decision: PolicyDecision,
  plan: Awaited<ReturnType<typeof deliveryPlan>>,
): PolicyDecision {
  if (
    plan.delivery.passed ||
    ["denied", "unsupported"].includes(decision.outcome)
  )
    return decision;
  return {
    outcome: "denied",
    reasons: [
      "The configuration or title check failed. Use a plain title without markup or hidden direction changes, then revise the request.",
    ],
  };
}

export function reviewDigest(
  plan: string,
  reviewer: string,
  expires: number,
  kind: ReviewKind,
  authority?: string,
) {
  return platformDigest({ plan, reviewer, expires, kind, authority });
}

export type ReviewKind = "human" | "agent" | "unknown";
export type ReleaseProgress = {
  plan: string;
  candidate: string;
  provider?: "applied" | "unchanged" | "unknown" | "partial" | "refused";
  publication?: number;
  application?: string;
  page?: string;
  closed?: boolean;
};

// Account evidence from the reviewed source pin is separate from the
// authority to change settings. Never transfer these claims to another pin.
export function sourceProvenance(commit: string) {
  const observed = commit === "16871d2bdeddeccafb879a4028a97544ab809d2e";
  return {
    commit,
    authorKind: "unknown",
    independentCodeReview: "unknown",
    pullRequest: observed
      ? "https://github.com/loftwah/app-composer-guestbook/pull/65"
      : null,
    submittedBy: observed ? "loftwah" : null,
    mergedBy: observed ? "loftwah" : null,
    branch: observed ? "main" : null,
    protectionAtMerge: "unknown",
    loggedReviews: observed ? 0 : null,
    diffSha256: observed
      ? "3130ee1e858b4694fd482be88826575d90208b05273d0e217e4efbd39caa66e2"
      : null,
  };
}
