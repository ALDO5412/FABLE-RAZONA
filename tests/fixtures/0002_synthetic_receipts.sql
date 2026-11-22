-- Synthetic-only receipt ledger; do not apply to production without approval.
CREATE TABLE IF NOT EXISTS memory_receipts (
 operation_id TEXT PRIMARY KEY NOT NULL,
 case_id TEXT NOT NULL,
 state_id TEXT NOT NULL,
 actor_sub TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 payload_sha256 TEXT NOT NULL,
 receipt_json TEXT NOT NULL,
 FOREIGN KEY(case_id) REFERENCES cases(case_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_synthetic_receipts_case ON memory_receipts(case_id,state_id,revision);
