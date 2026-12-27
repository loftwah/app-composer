import type { D1Database } from "@cloudflare/workers-types";
import { readComposerReceiptHistory } from "./command-centre.ts";
import { captureInboxReviewThreads, FeedbackError } from "./owner-feedback.ts";
import type { InboxReviewComparison, InboxReviewRecord, InboxReviewSnapshot, SavedInboxReview } from "./owner-feedback-contract.ts";

const metadata = "id, build, saved_at AS savedAt, acknowledged_at AS acknowledgedAt, scheduled_for AS scheduledFor";

export async function listSavedInboxReviews(db: D1Database, owner: string) {
  const { results } = await db.prepare(`SELECT ${metadata} FROM composer_inbox_weekly_reviews
    WHERE owner_id=? ORDER BY saved_at DESC,id DESC LIMIT 20`).bind(owner).all<InboxReviewRecord>();
  return results;
}

export async function readSavedInboxReview(db: D1Database, owner: string, id: string): Promise<SavedInboxReview | null> {
  const row = await db.prepare(`SELECT ${metadata}, snapshot FROM composer_inbox_weekly_reviews
    WHERE owner_id=? AND id=?`).bind(owner, id).first<InboxReviewRecord & { snapshot: string }>();
  return row ? { ...row, snapshot: JSON.parse(row.snapshot) } : null;
}

export async function compareSavedInboxReview(db: D1Database, owner: string, review: SavedInboxReview): Promise<InboxReviewComparison | null> {
  const previous = await db.prepare(`SELECT id, saved_at AS savedAt, snapshot FROM composer_inbox_weekly_reviews
    WHERE owner_id=? AND saved_at<? ORDER BY saved_at DESC,id DESC LIMIT 1`).bind(owner, review.savedAt)
    .first<{ id: string; savedAt: string; snapshot: string }>();
  if (!previous) return null;
  const earlier: InboxReviewSnapshot = JSON.parse(previous.snapshot);
  const from = Date.parse(previous.savedAt);
  const to = Date.parse(review.savedAt);
  const savedChanges = review.snapshot.projectRequestChanges;
  const priorChanges = earlier.projectRequestChanges;
  // The earlier review can finish reading GitHub after its Inbox was captured.
  // Compare exact saved events so updates during that interval still surface.
  const newChanges = savedChanges?.items.filter((event) => {
    if (priorChanges) return !priorChanges.items.some((old) => old.id === event.id && old.revision === event.revision);
    const occurred = Date.parse(event.updatedAt);
    return occurred > from && occurred <= to;
  });
  const projectRequestChanges = savedChanges && newChanges ? {
    items: newChanges,
    hasMore: savedChanges.hasMore,
  } : null;
  const lists = (snapshot: InboxReviewSnapshot) => [snapshot.review, snapshot.incidents, snapshot.projectRequests];
  const before = lists(earlier);
  const after = lists(review.snapshot);
  const byId = new Map(before.flatMap((list) => list?.items ?? []).map((thread) => [thread.id, thread.revision]));
  const threads = after.flatMap((list) => list?.items ?? []).flatMap((thread) => {
    const previousRevision = byId.get(thread.id);
    const described = projectRequestChanges?.items.some((event) => event.id === thread.id && event.revision === thread.revision);
    return !described && previousRevision !== undefined && thread.revision > previousRevision
      ? [{ ...thread, previousRevision }] : [];
  });
  const currentResearch = review.snapshot.research;
  const priorResearch = earlier.research;
  const researchChanges = currentResearch && priorResearch ? {
    items: currentResearch.items.filter((entry) =>
      !priorResearch.items.some((old) => old.id === entry.id && old.revision === entry.revision)),
    hasMore: currentResearch.hasMore || priorResearch.hasMore,
  } : null;
  const history = review.snapshot.history;
  const priorReceipts = earlier.history.state === "ok" ? earlier.history.items : [];
  const receipts = history.state !== "ok" ? null :
    history.items.flatMap<NonNullable<InboxReviewComparison["receipts"]>[number]>((receipt) => {
      const old = priorReceipts.find(({ revision }) => revision === receipt.revision);
      if (old?.stage === "deployed" && receipt.stage === "verified")
        return [{ kind: "verification-confirmed", receipt }];
      if (old && (old.stage !== receipt.stage || old.verificationScope !== receipt.verificationScope)) {
        const { url, stage, verificationScope } = old;
        return [{ kind: "verification-revised", receipt, previousReceipt: { url, stage, verificationScope } }];
      }
      const posted = Date.parse(receipt.createdAt);
      return !old && posted > from && posted <= to ? [{ kind: "posted", receipt }] : [];
    });
  return {
    previous: { id: previous.id, savedAt: previous.savedAt },
    threads,
    threadsLimited: [...before, ...after].some((list) => !list || list.hasMore),
    projectRequestChanges,
    researchChanges,
    receipts,
    receiptReadIncomplete: earlier.history.state !== "ok" || Boolean(earlier.history.reason) ||
      (history.state === "ok" && Boolean(history.reason)),
  };
}

export async function prepareInboxReview(db: D1Database, owner: string): Promise<InboxReviewSnapshot> {
  const [threads, history] = await Promise.all([
    captureInboxReviewThreads(db, owner),
    readComposerReceiptHistory().catch(() => ({
      state: "unknown" as const, reason: "Recent release receipts could not be checked.",
    })),
  ]);
  return { ...threads, history };
}

export async function saveInboxReview(db: D1Database, owner: string, id: string, build: string) {
  const existing = await readSavedInboxReview(db, owner, id);
  if (existing) return existing;
  const snapshot = await prepareInboxReview(db, owner);
  await db.prepare(`INSERT INTO composer_inbox_weekly_reviews (owner_id,id,build,saved_at,snapshot)
    VALUES (?,?,?,?,?) ON CONFLICT(owner_id,id) DO NOTHING`).bind(
    owner, id, build, new Date().toISOString(), JSON.stringify(snapshot),
  ).run();
  const saved = await readSavedInboxReview(db, owner, id);
  if (!saved) throw new FeedbackError("The review could not be saved. Try again.", 503);
  return saved;
}

export async function acknowledgeInboxReview(db: D1Database, owner: string, id: string) {
  await db.prepare(`UPDATE composer_inbox_weekly_reviews SET acknowledged_at=?
    WHERE owner_id=? AND id=? AND acknowledged_at IS NULL`).bind(new Date().toISOString(), owner, id).run();
  const review = await readSavedInboxReview(db, owner, id);
  if (!review) throw new FeedbackError("That weekly review is unavailable.", 404);
  return review;
}
