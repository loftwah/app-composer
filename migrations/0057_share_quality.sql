-- Optional craft assessment is separate from personal likes and discovery taste.
ALTER TABLE composer_share_feedback ADD COLUMN quality INTEGER
  CHECK (quality IS NULL OR quality BETWEEN 1 AND 5);
