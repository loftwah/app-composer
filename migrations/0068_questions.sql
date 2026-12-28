-- Each owner controls a separate bounded queue in each eligible workspace.
CREATE TABLE creator_questions (
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  public_key TEXT NOT NULL UNIQUE,
  revision INTEGER NOT NULL CHECK (revision > 0),
  state TEXT NOT NULL CHECK (json_valid(state) AND length(state)<=200000),
  expires_at INTEGER,
  PRIMARY KEY (workspace_id,user_id),
  FOREIGN KEY (workspace_id,user_id) REFERENCES creator_members(workspace_id,user_id) ON DELETE CASCADE
);
CREATE INDEX creator_questions_expiring ON creator_questions(expires_at) WHERE expires_at IS NOT NULL;
