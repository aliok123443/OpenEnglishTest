CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO books (name) VALUES ('Open English');

ALTER TABLE words ADD COLUMN book_id INTEGER REFERENCES books(id);
UPDATE words SET book_id = (SELECT id FROM books WHERE name = 'Open English') WHERE book_id IS NULL;

CREATE TABLE words_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  english TEXT NOT NULL COLLATE NOCASE,
  russian TEXT NOT NULL,
  kazakh TEXT NOT NULL,
  page_start INTEGER NOT NULL CHECK (page_start > 0),
  page_end INTEGER NOT NULL CHECK (page_end >= page_start),
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (book_id, english, page_start, page_end)
);

INSERT INTO words_new (id, english, russian, kazakh, page_start, page_end, book_id, created_at, updated_at)
SELECT id, english, russian, kazakh, page_start, page_end, book_id, created_at, updated_at FROM words;

DROP TABLE words;
ALTER TABLE words_new RENAME TO words;
CREATE INDEX IF NOT EXISTS idx_words_book_pages ON words(book_id, page_start, page_end);
CREATE INDEX IF NOT EXISTS idx_words_english ON words(english);

CREATE TABLE page_ranges_new (
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  page_start INTEGER NOT NULL CHECK (page_start > 0),
  page_end INTEGER NOT NULL CHECK (page_end >= page_start),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (book_id, page_start, page_end)
);

INSERT INTO page_ranges_new (book_id, page_start, page_end, created_at)
SELECT (SELECT id FROM books WHERE name = 'Open English'), page_start, page_end, created_at FROM page_ranges;

DROP TABLE page_ranges;
ALTER TABLE page_ranges_new RENAME TO page_ranges;
CREATE INDEX IF NOT EXISTS idx_page_ranges_book ON page_ranges(book_id, page_start, page_end);
