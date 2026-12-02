CREATE TABLE composer_inbox_weekly_reviews (
  owner_id TEXT NOT NULL,
  id TEXT NOT NULL,
  build TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  acknowledged_at TEXT,
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  PRIMARY KEY (owner_id, id)
);

CREATE INDEX composer_inbox_weekly_reviews_recent
  ON composer_inbox_weekly_reviews(owner_id, saved_at DESC, id DESC);
