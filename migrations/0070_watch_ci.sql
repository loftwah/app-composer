-- One finite watch per owner in a workspace. No active defaults.
CREATE TABLE composer_watch_ci (
 workspace_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 membership TEXT NOT NULL,
 revision INTEGER NOT NULL,
 due INTEGER,
 record TEXT NOT NULL CHECK(json_valid(record)),
 PRIMARY KEY(workspace_id,user_id),
 FOREIGN KEY(workspace_id,user_id) REFERENCES creator_members(workspace_id,user_id) ON DELETE CASCADE
);
CREATE INDEX composer_watch_ci_due ON composer_watch_ci(due) WHERE due IS NOT NULL;
