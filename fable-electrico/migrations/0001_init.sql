CREATE TABLE IF NOT EXISTS cases (
 id TEXT PRIMARY KEY,
 tenant TEXT NOT NULL CHECK (tenant = 'fable-electrico'),
 question TEXT NOT NULL,
 synthetic INTEGER NOT NULL CHECK (synthetic = 1),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_electrico_cases_tenant ON cases(tenant,created_at);
