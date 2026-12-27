-- The operator owns one pending mount change per installation.
-- No timeout can prove that an interrupted Worker upload has stopped.
CREATE TABLE IF NOT EXISTS composer_mount_promotion (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  claim TEXT NOT NULL,
  source_sha TEXT NOT NULL,
  base_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('building','uploading')),
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
