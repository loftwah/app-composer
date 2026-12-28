-- One optional maintenance task per owner and workspace. A removed task
-- leaves an empty revision so a stale editor cannot resurrect its schedule.
CREATE TABLE composer_maintenance_tasks (
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>0),
  scope TEXT NOT NULL,
  record TEXT NOT NULL CHECK(json_valid(record)),
  due INTEGER,
  PRIMARY KEY(workspace_id,user_id),
  FOREIGN KEY(workspace_id,user_id) REFERENCES creator_members(workspace_id,user_id) ON DELETE CASCADE
);
CREATE INDEX composer_maintenance_due ON composer_maintenance_tasks(due) WHERE due IS NOT NULL;
