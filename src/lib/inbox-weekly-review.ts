import type { D1Database } from "@cloudflare/workers-types";
import { readComposerReceiptHistory } from "./command-centre.ts";
import { captureInboxReviewThreads, FeedbackError } from "./owner-feedback.ts";
import type { InboxReviewRecord, InboxReviewSnapshot, SavedInboxReview } from "./owner-feedback-contract.ts";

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
