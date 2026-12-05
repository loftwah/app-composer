-- The inbox queries current public replies. Only owner-authored follow-up work is saved.
CREATE TABLE creator_bluesky_audience_work (
  delivery_key TEXT NOT NULL REFERENCES creator_share_deliveries(idempotency_key) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  reply_uri TEXT NOT NULL CHECK (length(reply_uri) BETWEEN 1 AND 1024),
  reply_cid TEXT NOT NULL CHECK (length(reply_cid) BETWEEN 1 AND 256),
  status TEXT NOT NULL CHECK (status IN ('needs_reply','waiting','done')),
  note TEXT NOT NULL CHECK (length(note) <= 1000),
  draft TEXT NOT NULL CHECK (length(draft) <= 3000),
  revision INTEGER NOT NULL CHECK (revision > 0),
  request_id TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (delivery_key, owner_id, reply_uri)
);
