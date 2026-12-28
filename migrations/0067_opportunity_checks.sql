-- One shared record per reviewed official listing. Absence means paused.
CREATE TABLE opportunity_checks (
  listing TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  version INTEGER NOT NULL DEFAULT 0,
  lease_until INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL DEFAULT 0,
  schedule_by TEXT,
  schedule_at INTEGER,
  policy TEXT,
  evidence TEXT NOT NULL DEFAULT '{}'
);
