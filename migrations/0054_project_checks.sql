CREATE TABLE composer_project_checks (
  project TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK (slot >= 0 AND slot % 900000 = 0),
  observed_at INTEGER NOT NULL CHECK (observed_at >= 0),
  state TEXT NOT NULL CHECK (state IN ('passed', 'http', 'contract', 'timeout', 'network')),
  status INTEGER CHECK (status BETWEEN 100 AND 599),
  elapsed_ms INTEGER NOT NULL CHECK (elapsed_ms >= 0),
  revision TEXT CHECK (length(revision) BETWEEN 7 AND 64),
  PRIMARY KEY (project, slot)
) WITHOUT ROWID;

CREATE INDEX composer_project_checks_retention ON composer_project_checks(slot);
