import type { D1Database } from "@cloudflare/workers-types";
import { PluginRouteError } from "emdash";
import type { Decision } from "./portfolio-decision-contract.ts";
import { followingReview } from "./private-social-review.ts";

export const followingGroupDecision = "x-follow-group-flags";

type FlagBatch = { accounts: string[]; at: string; snapshot: string; undoneAt?: string };
type GroupDecision = Decision & { flags: { revision: number; batches: FlagBatch[] } };

export async function readFollowingFlags(db: D1Database, owner: string) {
  const row = await db.prepare(`
    SELECT brief FROM composer_decision_briefs WHERE owner_id = ? AND decision_id = ?
  `).bind(owner, followingGroupDecision).first<{ brief: string }>();
  const decision = row ? JSON.parse(row.brief) as GroupDecision : undefined;
  const batches = decision?.flags.batches ?? [];
  const active = batches.filter((batch) => !batch.undoneAt);
  return {
    encoded: row?.brief,
    revision: decision?.flags.revision ?? 0,
    batches,
    latest: active.at(-1),
    flagged: new Set(active.flatMap(({ accounts }) => accounts)),
  };
}

export async function writeFollowingFlags(
  db: D1Database, owner: string, current: Awaited<ReturnType<typeof readFollowingFlags>>, batches: FlagBatch[],
) {
  const now = new Date().toISOString();
  const decision: GroupDecision = {
    id: followingGroupDecision,
    project: "X following review",
    question: "Which groups did you flag for removal review?",
    context: "The private X review shows active and individually overridden group flags.",
    archived: true,
    maxSelections: 1,
    sources: [{ label: "Open private X review", url: `https://composer.loftwah.com${followingReview}` }],
    options: [],
    flags: { revision: current.revision + 1, batches },
  };
  const result = await db.prepare(`
    INSERT INTO composer_decision_briefs (owner_id, decision_id, brief, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (owner_id, decision_id) DO UPDATE SET brief = excluded.brief
    WHERE composer_decision_briefs.brief = ?
    RETURNING decision_id
  `).bind(owner, followingGroupDecision, JSON.stringify(decision), now, current.encoded ?? null)
    .first<{ decision_id: string }>();
  if (!result)
    throw new PluginRouteError("GROUP_CHANGED", "A group flag changed in another session. Reload the review and try again.", 409);
}
