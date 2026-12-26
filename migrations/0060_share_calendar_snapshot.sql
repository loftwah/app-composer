-- Match the workspace snapshot order so SQLite can stop after 200 items.
CREATE INDEX IF NOT EXISTS creator_share_calendar_snapshot
  ON creator_share_calendar_items(
    workspace_id,
    CASE WHEN scheduled_at IS NULL THEN 1 ELSE 0 END,
    scheduled_at,
    updated_at DESC,
    id
  );
