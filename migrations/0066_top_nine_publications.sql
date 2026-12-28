-- One publication slot per workspace owner. A deleted slot holds no board.
CREATE TABLE IF NOT EXISTS creator_top_nine (
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  state TEXT NOT NULL CHECK (state IN ('published','unlisted','deleted')),
  public_key TEXT UNIQUE,
  board_json TEXT,
  previous_json TEXT,
  changed_at TEXT NOT NULL,
  last_command TEXT NOT NULL,
  PRIMARY KEY (workspace_id, user_id),
  FOREIGN KEY (workspace_id,user_id) REFERENCES creator_members(workspace_id,user_id) ON DELETE CASCADE,
  CHECK ((state = 'published') = (public_key IS NOT NULL)),
  CHECK ((state = 'deleted') = (board_json IS NULL)),
  CHECK (state <> 'deleted' OR previous_json IS NULL)
);
