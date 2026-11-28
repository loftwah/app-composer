-- A quick like is personal taste. Preserve the existing revision's vote and note.
ALTER TABLE composer_share_feedback ADD COLUMN quick_like INTEGER
  CHECK (quick_like IS NULL OR quick_like IN (0, 1));
ALTER TABLE composer_share_feedback ADD COLUMN quick_only INTEGER NOT NULL DEFAULT 0
  CHECK (quick_only IN (0, 1));
