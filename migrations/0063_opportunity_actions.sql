-- Extend the resource action collector without rebuilding the retained totals.
-- No listing, search, draft, identity, URL or individual event is stored.
CREATE TABLE composer_opportunity_usage (
 day TEXT NOT NULL,
 resource TEXT NOT NULL CHECK(resource = 'opportunities'),
 action TEXT NOT NULL CHECK(action IN ('directory_open','detail_open','organiser_click')),
 n INTEGER NOT NULL CHECK(n BETWEEN 1 AND 1000),
 PRIMARY KEY(day,resource,action)
) WITHOUT ROWID;
