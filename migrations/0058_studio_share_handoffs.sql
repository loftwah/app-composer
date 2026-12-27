-- Protect Studio retries across calendar edits and hard deletes. No titles,
-- assets or provider data. Deleting a workspace clears its retry history.
CREATE TABLE IF NOT EXISTS creator_studio_share_handoffs (
  workspace_id TEXT NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  handoff TEXT NOT NULL CHECK(length(handoff)=64),
  item_id TEXT UNIQUE REFERENCES creator_share_calendar_items(id) ON DELETE SET NULL,
  PRIMARY KEY (workspace_id, handoff)
);
