-- Only explicit owner saves store metadata. Provider text stays at Bluesky.
ALTER TABLE creator_bluesky_audience_work ADD COLUMN triage_json TEXT;
