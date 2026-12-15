-- App Composer · https://composer.loftwah.com/articles/why-databases-rewrite-data
-- Run with sqlite3 :memory: < receipt-replay.sql
-- Fictional inputs and short digest labels. Only temporary tables are used.
CREATE TEMP TABLE deliveries (
  attempt INTEGER PRIMARY KEY, project TEXT, job TEXT, event TEXT,
  object_key TEXT, digest TEXT
);
INSERT INTO temp.deliveries VALUES
  (1, 'north', 'job-42', 'done', 'north/result.webp', 'A'),
  (2, 'north', 'job-42', 'done', 'north/result.webp', 'A'),
  (3, 'north', 'job-42', 'done', 'north/result.webp', 'B'),
  (4, 'south', 'job-42', 'done', 'south/result.webp', 'C');

CREATE TEMP TABLE receipts (
  project TEXT NOT NULL, job TEXT NOT NULL, event TEXT NOT NULL,
  object_key TEXT NOT NULL, digest TEXT NOT NULL, first_attempt INTEGER NOT NULL,
  PRIMARY KEY (project, job, event)
);

-- The first receipt commits. Imagine the acknowledgement never arrives.
BEGIN;
INSERT INTO temp.receipts
  SELECT project, job, event, object_key, digest, attempt
  FROM temp.deliveries WHERE attempt = 1;
COMMIT;

-- Retry in order, then inspect conflicts before acknowledging the batch.
BEGIN;
INSERT INTO temp.receipts
  SELECT project, job, event, object_key, digest, attempt
  FROM temp.deliveries WHERE attempt > 1 ORDER BY attempt
  ON CONFLICT (project, job, event) DO NOTHING;
COMMIT;

SELECT d.attempt, d.project, d.job,
  CASE WHEN d.attempt = r.first_attempt THEN 'saved'
       WHEN d.object_key = r.object_key AND d.digest = r.digest THEN 'retry'
       ELSE 'conflict' END AS outcome,
  r.digest AS retained_digest
FROM temp.deliveries d JOIN temp.receipts r USING (project, job, event)
ORDER BY d.attempt;
