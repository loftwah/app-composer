-- The primary key starts with workspace_id. Workspace pickers start with the user.
CREATE INDEX IF NOT EXISTS creator_members_user ON creator_members(user_id);
