CREATE TABLE IF NOT EXISTS page_ranges (
  page_start INTEGER NOT NULL CHECK (page_start > 0),
  page_end INTEGER NOT NULL CHECK (page_end >= page_start),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (page_start, page_end)
);
