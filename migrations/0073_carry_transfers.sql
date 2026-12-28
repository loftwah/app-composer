-- Synthetic Carry / forward files only. Keep a revision after reset so stale
-- clients cannot restore a removed copy by repeating the first upload.
CREATE TABLE composer_carry_transfers (
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  version TEXT NOT NULL,
  file TEXT CHECK(file IS NULL OR (length(file)<=134000 AND json_valid(file))),
  retired TEXT,
  CHECK((file IS NULL) != (retired IS NULL)),
  PRIMARY KEY(workspace_id,user_id),
  FOREIGN KEY(workspace_id,user_id) REFERENCES creator_members(workspace_id,user_id) ON DELETE CASCADE
);
