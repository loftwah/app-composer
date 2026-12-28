-- One installation-level collection. Drafts and releases change atomically.
CREATE TABLE IF NOT EXISTS composer_display_cabinet (
  installation TEXT PRIMARY KEY,
  revision INTEGER NOT NULL CHECK (revision > 0),
  placements TEXT NOT NULL CHECK(json_valid(placements)),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
