import type { D1Database } from "@cloudflare/workers-types";
import type { z } from "zod";
import { prepareInboxReview } from "./inbox-weekly-review.ts";
import { FeedbackError } from "./owner-feedback.ts";
import type { InboxReviewSchedule, InboxReviewSnapshot, inboxScheduleMutation } from "./owner-feedback-contract.ts";

const melbourne = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Australia/Melbourne", year: "numeric", month: "numeric", day: "numeric",
  hour: "numeric", minute: "numeric", hourCycle: "h23",
});
const week = 7 * 24 * 60 * 60 * 1000;
const retryDelay = 30 * 60 * 1000;
const maximumAttempts = 3;

function localCalendarTime(date: Date) {
  const values = Object.fromEntries(melbourne.formatToParts(date).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute);
}

export function nextWeeklyInboxReview(after: Date) {
  const local = new Date(localCalendarTime(after));
  const sunday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(),
    local.getUTCDate() + (7 - local.getUTCDay()) % 7, 19);
  const toInstant = (localTime: number) => 2 * localTime - localCalendarTime(new Date(localTime));
  const instant = toInstant(sunday);
  return new Date(instant > after.getTime() ? instant : toInstant(sunday + week)).toISOString();
}

const columns = "revision,enabled,due_at AS dueAt,retry_at AS retryAt,attempts,last_attempt_at AS lastAttemptAt,last_state AS lastState,last_review_id AS lastReviewId,last_prepared_at AS lastPreparedAt";
// Installed EmDash stores its current administrator role and disabled flag in users.
const administrator = "EXISTS (SELECT 1 FROM users WHERE id=? AND role=50 AND disabled=0)";

export async function readInboxReviewSchedule(db: D1Database, owner: string): Promise<InboxReviewSchedule> {
  return await db.prepare(`SELECT ${columns} FROM composer_inbox_review_schedule WHERE owner_id=?`)
    .bind(owner).first<InboxReviewSchedule>() ?? {
    revision: 0, enabled: 0, dueAt: null, retryAt: null, attempts: 0,
    lastAttemptAt: null, lastState: null, lastReviewId: null, lastPreparedAt: null,
  };
}

export async function updateInboxReviewSchedule(
  db: D1Database, owner: string, input: z.infer<typeof inboxScheduleMutation>, now = new Date(),
) {
  if (input.action === "retry-weekly-schedule") {
    const row = await db.prepare(`UPDATE composer_inbox_review_schedule
      SET revision=revision+1,retry_at=?,attempts=0
      WHERE owner_id=? AND revision=? AND enabled=1 AND last_state='sources-unavailable'
        AND due_at<=? AND ${administrator} RETURNING ${columns}`)
      .bind(now.toISOString(), owner, input.revision, now.toISOString(), owner).first<InboxReviewSchedule>();
    if (row) return row;
  } else {
    const due = nextWeeklyInboxReview(now);
    const enabled = Number(input.enabled);
    const retryAt = input.enabled ? due : null;
    const statement = input.revision === 0
      ? db.prepare(`INSERT INTO composer_inbox_review_schedule (owner_id,revision,enabled,due_at,retry_at)
          SELECT ?,1,?,?,? WHERE ${administrator} ON CONFLICT(owner_id) DO NOTHING RETURNING ${columns}`)
          .bind(owner, enabled, due, retryAt, owner)
      : db.prepare(`UPDATE composer_inbox_review_schedule
          SET revision=revision+1,enabled=?,due_at=?,retry_at=?,attempts=0
          WHERE owner_id=? AND revision=? AND ${administrator} RETURNING ${columns}`)
          .bind(enabled, due, retryAt, owner, input.revision, owner);
    const row = await statement.first<InboxReviewSchedule>();
    if (row) return row;
  }
  throw new FeedbackError("The weekly schedule changed or could not be saved. Check the current setting and try again.", 409);
}

type DueReview = { owner: string; dueAt: string; retryAt: string; revision: number; attempts: number };
const stillDue = `owner_id=? AND revision=? AND due_at=? AND retry_at=? AND enabled=1 AND ${administrator}`;

async function recordScheduledReview(db: D1Database, row: DueReview, scheduledTime: Date, build: string) {
  const bindings = [row.owner, row.revision, row.dueAt, row.retryAt, row.owner];
  const snapshot = await prepareInboxReview(db, row.owner).catch(() => null);
  const attemptedAt = new Date().toISOString();
  if (!snapshot || snapshot.history.state === "unknown" || snapshot.history.reason) {
    const attempts = Math.min(row.attempts + 1, maximumAttempts);
    // Keep the missed slot pending. After the short retries, the same slot
    // gets another chance on the normal weekly cadence.
    const retryAt = attempts < maximumAttempts
      ? new Date(scheduledTime.getTime() + retryDelay).toISOString()
      : nextWeeklyInboxReview(scheduledTime);
    await db.prepare(`UPDATE composer_inbox_review_schedule
      SET attempts=?,retry_at=?,last_attempt_at=?,last_state='sources-unavailable' WHERE ${stillDue}`)
      .bind(attempts, retryAt, attemptedAt, ...bindings).run();
    return;
  }

  const id = crypto.randomUUID();
  const next = nextWeeklyInboxReview(scheduledTime);
  const review = JSON.stringify(snapshot satisfies InboxReviewSnapshot);
  await db.batch([
    db.prepare(`INSERT INTO composer_inbox_weekly_reviews (owner_id,id,build,saved_at,snapshot,scheduled_for)
      SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM composer_inbox_review_schedule WHERE ${stillDue})`)
      .bind(row.owner, id, build, attemptedAt, review, row.dueAt, ...bindings),
    db.prepare(`UPDATE composer_inbox_review_schedule SET due_at=?,retry_at=?,attempts=0,
      last_attempt_at=?,last_state='prepared',last_review_id=?,last_prepared_at=? WHERE ${stillDue}`)
      .bind(next, next, attemptedAt, id, attemptedAt, ...bindings),
  ]);
}

export async function runScheduledInboxReviews(db: D1Database, scheduledTime: Date, build: string) {
  const { results } = await db.prepare(`SELECT owner_id AS owner,revision,due_at AS dueAt,retry_at AS retryAt,attempts
    FROM composer_inbox_review_schedule AS scheduled
    WHERE enabled=1 AND retry_at<=? AND EXISTS (
      SELECT 1 FROM users WHERE id=scheduled.owner_id AND role=50 AND disabled=0
    ) ORDER BY retry_at,owner_id LIMIT 4`).bind(scheduledTime.toISOString()).all<DueReview>();
  const runs = await Promise.allSettled(results.map((row) => recordScheduledReview(db, row, scheduledTime, build)));
  if (runs.some((run) => run.status === "rejected")) throw new Error("Weekly review preparation was interrupted.");
}
