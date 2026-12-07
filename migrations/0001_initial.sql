CREATE TABLE IF NOT EXISTS words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  english TEXT NOT NULL COLLATE NOCASE,
  russian TEXT NOT NULL,
  kazakh TEXT NOT NULL,
  page_start INTEGER NOT NULL CHECK (page_start > 0),
  page_end INTEGER NOT NULL CHECK (page_end >= page_start),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (english, page_start, page_end)
);

CREATE INDEX IF NOT EXISTS idx_words_pages ON words(page_start, page_end);
CREATE INDEX IF NOT EXISTS idx_words_english ON words(english);
