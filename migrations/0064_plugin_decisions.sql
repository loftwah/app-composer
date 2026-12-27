-- Private review advice only. Nothing in installation, consent or policy reads this table.
CREATE TABLE IF NOT EXISTS composer_plugin_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target TEXT NOT NULL,
  prior INTEGER NOT NULL,
  actor TEXT NOT NULL,
  choice TEXT NOT NULL CHECK(choice IN ('defer','retain','report','replace','withdraw')),
  decided_at TEXT NOT NULL,
  UNIQUE(target, prior)
);
