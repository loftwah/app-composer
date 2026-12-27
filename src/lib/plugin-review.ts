import { z } from "zod";
import type { TrustSnapshot, CuratedPlugin } from "./plugin-trust-contract.ts";

export const options = {
  defer:
    "Defer until compatibility and permissions are verified. Keep the current site unchanged.",
  retain:
    "Keep the current build under review. Restrict outbound access and check the next release before any change.",
  report:
    "Prepare a report for the publisher. Exclude site records and credentials. Nothing is sent here.",
  replace:
    "Compare a replacement or maintained fork. Check the licence, rebuild the last good source and budget for a maintainer.",
  withdraw: "Withdraw this recommendation and reopen the review.",
};
export const decision = z
  .object({
    id: z.number().int().positive(),
    target: z.string().max(1500),
    actor: z.string().max(256),
    choice: z.enum(["defer", "retain", "report", "replace", "withdraw"]),
    decided_at: z.iso.datetime(),
  })
  .strict();

export function reviewTarget(snapshot: TrustSnapshot, p: CuratedPlugin) {
  return JSON.stringify([
    "composer.loftwah.com",
    "production",
    snapshot.host.emdash,
    snapshot.policy,
    snapshot.observedAt,
    p.did,
    p.slug,
    p.version,
    p.releaseCid,
    p.checksum,
  ]);
}

// Attach only evidence from the same publisher, package and exact release.
// Never derive an advisory match from a name or a WordPress equivalent.
export function matchingAdvisory(
  p: CuratedPlugin,
  record: {
    did: string;
    slug: string;
    version: string;
    releaseCid: string;
    checksum: string | null;
    status: "confirmed" | "disputed" | "withdrawn";
    advisory: CuratedPlugin["advisory"];
  },
) {
  if (
    !p.checksum ||
    record.did !== p.did ||
    record.slug !== p.slug ||
    record.version !== p.version ||
    record.releaseCid !== p.releaseCid ||
    record.checksum !== p.checksum ||
    record.status !== "confirmed"
  )
    return undefined;
  return record.advisory;
}

// A caller with access to the Security Desk supplies its already-qualified
// records. There is no external fetch or implied access to a licensed feed.
export function securityDeskSource(
  records: ReadonlyArray<Parameters<typeof matchingAdvisory>[1]>,
  snapshot: TrustSnapshot,
) {
  return {
    id: "security-desk",
    async read(input: { did: string; slug: string; version: string }) {
      const p = snapshot.packages.find(
        (p) =>
          p.did === input.did &&
          p.slug === input.slug &&
          p.version === input.version,
      );
      if (!p) throw Error("Unknown release");
      const matches = records.filter(
        (r) => r.did === p.did && r.slug === p.slug && r.version === p.version,
      );
      if (matches.length !== 1)
        throw Error("Ambiguous or missing advisory coverage");
      const advisory = matchingAdvisory(p, matches[0]);
      if (
        !advisory ||
        !advisory.checkedAt ||
        Math.abs(
          Date.parse(advisory.checkedAt) - Date.parse(snapshot.observedAt),
        ) > 86400000
      )
        throw Error("Unconfirmed or stale evidence");
      return advisory;
    },
  };
}
