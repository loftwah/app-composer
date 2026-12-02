ALTER TABLE composer_inbox_weekly_reviews ADD COLUMN scheduled_for TEXT;

CREATE TABLE composer_inbox_review_schedule (
  owner_id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL CHECK (revision > 0),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  due_at TEXT NOT NULL,
  retry_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TEXT,
  last_state TEXT CHECK (last_state IN ('prepared', 'sources-unavailable')),
  last_review_id TEXT,
  last_prepared_at TEXT
);

CREATE INDEX composer_inbox_review_schedule_due
  ON composer_inbox_review_schedule(retry_at) WHERE enabled=1;
