-- FABLE RAZONA: estructura vacía. No contiene expedientes ni datos reales.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS cases (
  case_id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  status TEXT NOT NULL DEFAULT 'synthetic',
  CHECK (length(case_id) BETWEEN 8 AND 128),
  CHECK (status IN ('synthetic','disabled'))
);
CREATE TABLE IF NOT EXISTS case_states (
  case_id TEXT NOT NULL,
  state_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  payload_json TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (case_id, state_id),
  FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE RESTRICT,
  CHECK (length(state_id) BETWEEN 1 AND 128)
);
CREATE TABLE IF NOT EXISTS audit_events (
  event_id TEXT PRIMARY KEY NOT NULL,
  case_id TEXT,
  action TEXT NOT NULL,
  actor_sub TEXT NOT NULL,
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  result TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_audit_case_time ON audit_events(case_id, occurred_at);
