CREATE TABLE IF NOT EXISTS scan_forms (
  code TEXT PRIMARY KEY,
  answer_key TEXT NOT NULL,
  question_count INTEGER NOT NULL CHECK (question_count > 0 AND question_count <= 200),
  layout_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL DEFAULT (datetime('now', '+90 days'))
);

CREATE INDEX IF NOT EXISTS idx_scan_forms_expires ON scan_forms(expires_at);
