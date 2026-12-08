-- Discovery reactions remain in the existing private feedback store. "less" is
-- an explicit taste signal; "skip" only lowers an item for the current round.
ALTER TABLE composer_share_feedback ADD COLUMN discovery_signal TEXT
  CHECK (discovery_signal IS NULL OR discovery_signal IN ('less', 'skip'));
