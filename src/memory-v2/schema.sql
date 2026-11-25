-- Memory V2: dedicated synthetic-only database. Never apply to the existing fable-razona-db.
PRAGMA foreign_keys = ON;
CREATE TABLE cases(
 case_id TEXT PRIMARY KEY CHECK(case_id GLOB 'TEST-*'),
 status TEXT NOT NULL CHECK(status='synthetic')
);
CREATE TABLE grants(
 case_id TEXT NOT NULL REFERENCES cases(case_id),
 principal_sub TEXT NOT NULL,
 PRIMARY KEY(case_id,principal_sub)
);
CREATE TABLE heads(
 case_id TEXT NOT NULL REFERENCES cases(case_id),
 state_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 payload_json TEXT NOT NULL,
 payload_sha256 TEXT NOT NULL,
 operation_id TEXT NOT NULL UNIQUE,
 receipt_mac TEXT NOT NULL,
 PRIMARY KEY(case_id,state_id)
);
CREATE TABLE operations(
 operation_id TEXT PRIMARY KEY,
 case_id TEXT NOT NULL REFERENCES cases(case_id),
 state_id TEXT NOT NULL,
 principal_sub TEXT NOT NULL,
 expected_revision INTEGER NOT NULL,
 revision INTEGER NOT NULL,
 payload_json TEXT NOT NULL,
 payload_sha256 TEXT NOT NULL,
 receipt_mac TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 UNIQUE(case_id,state_id,revision)
);
CREATE TABLE audit(
 audit_id TEXT PRIMARY KEY,
 operation_id TEXT,
 case_id TEXT NOT NULL REFERENCES cases(case_id),
 principal_sub TEXT NOT NULL,
 action TEXT NOT NULL,
 outcome TEXT NOT NULL,
 metadata_json TEXT NOT NULL DEFAULT '{}',
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TRIGGER no_ops_update BEFORE UPDATE ON operations BEGIN SELECT RAISE(ABORT,'IMMUTABLE_OPERATIONS'); END;
CREATE TRIGGER no_ops_delete BEFORE DELETE ON operations BEGIN SELECT RAISE(ABORT,'IMMUTABLE_OPERATIONS'); END;
CREATE TRIGGER no_audit_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'IMMUTABLE_AUDIT'); END;
CREATE TRIGGER no_audit_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'IMMUTABLE_AUDIT'); END;

-- Logical memory categories share the same encrypted revisions and transaction path.
CREATE VIEW memory_semantic AS SELECT case_id,state_id,revision,operation_id FROM heads WHERE state_id GLOB 'TEST-SEM-*';
CREATE VIEW memory_episodic AS SELECT case_id,state_id,revision,operation_id FROM heads WHERE state_id GLOB 'TEST-EPI-*';
CREATE VIEW memory_operational AS SELECT case_id,state_id,revision,operation_id FROM heads WHERE state_id NOT GLOB 'TEST-SEM-*' AND state_id NOT GLOB 'TEST-EPI-*';

CREATE INDEX semantic_case_lookup ON heads(case_id,state_id) WHERE state_id GLOB 'TEST-SEM-*';

CREATE INDEX audit_case_time ON audit(case_id,created_at);
CREATE VIEW audit_events_compat AS SELECT audit_id AS event_id,case_id,action,principal_sub AS actor_sub,created_at AS occurred_at,outcome AS result,metadata_json FROM audit;
