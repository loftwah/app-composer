-- Attach immutable human requests to Brand Studio versions in the same account.
CREATE TABLE composer_brand_preview_reviews (
  scope TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  review_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  build TEXT NOT NULL,
  origin TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  returned_version INTEGER,
  PRIMARY KEY(scope,actor_id,review_id),
  FOREIGN KEY(scope,version) REFERENCES composer_admin_brand_versions(scope,version),
  FOREIGN KEY(scope,returned_version) REFERENCES composer_admin_brand_versions(scope,version)
);
CREATE INDEX composer_brand_review_history ON composer_brand_preview_reviews(scope,actor_id,origin,created_at DESC);
