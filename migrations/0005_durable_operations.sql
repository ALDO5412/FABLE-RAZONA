-- Candidate: synthetic staging only. Each receipt INSERT applies one state change
-- inside the same SQLite statement/transaction as the audit triggers.
CREATE TABLE synthetic_operations (
 operation_id TEXT PRIMARY KEY NOT NULL,
 actor_sub TEXT NOT NULL CHECK(length(actor_sub)>0),
 case_id TEXT NOT NULL REFERENCES cases(case_id),
 state_id TEXT NOT NULL,
 expected_version INTEGER NOT NULL CHECK(typeof(expected_version)='integer' AND expected_version>=0 AND expected_version<9007199254740991),
 request_sha256 TEXT NOT NULL CHECK(length(request_sha256)=64 AND request_sha256 NOT GLOB '*[^a-f0-9]*'),
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
 payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64 AND payload_sha256 NOT GLOB '*[^a-f0-9]*'),
 result_json TEXT NOT NULL CHECK(json_valid(result_json)),
 saved_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TRIGGER trg_operations_validate BEFORE INSERT ON synthetic_operations
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM synthetic_operations WHERE operation_id=NEW.operation_id) THEN RAISE(ABORT,'IMMUTABLE_OPERATION') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM cases WHERE case_id=NEW.case_id AND status='synthetic') THEN RAISE(ABORT,'CASE_NOT_FOUND') END;
 SELECT CASE WHEN (NEW.expected_version=0 AND EXISTS(SELECT 1 FROM case_states WHERE case_id=NEW.case_id AND state_id=NEW.state_id)) OR (NEW.expected_version>0 AND NOT EXISTS(SELECT 1 FROM case_states WHERE case_id=NEW.case_id AND state_id=NEW.state_id AND version=NEW.expected_version)) THEN RAISE(ABORT,'VERSION_CONFLICT') END;
END;
CREATE TRIGGER trg_operations_apply AFTER INSERT ON synthetic_operations
BEGIN
 INSERT INTO case_states(case_id,state_id,version,payload_json,payload_sha256)
 SELECT NEW.case_id,NEW.state_id,1,NEW.payload_json,NEW.payload_sha256 WHERE NEW.expected_version=0;
 UPDATE case_states SET version=NEW.expected_version+1,payload_json=NEW.payload_json,payload_sha256=NEW.payload_sha256,updated_at=NEW.saved_at
 WHERE case_id=NEW.case_id AND state_id=NEW.state_id AND version=NEW.expected_version AND NEW.expected_version>0;
END;
CREATE TRIGGER trg_operations_no_update BEFORE UPDATE ON synthetic_operations BEGIN SELECT RAISE(ABORT,'IMMUTABLE_OPERATION'); END;
CREATE TRIGGER trg_operations_no_delete BEFORE DELETE ON synthetic_operations BEGIN SELECT RAISE(ABORT,'IMMUTABLE_OPERATION'); END;
CREATE TRIGGER trg_state_insert_guard BEFORE INSERT ON case_states
WHEN typeof(NEW.version)!='integer' OR NEW.version!=1 OR EXISTS(SELECT 1 FROM case_states WHERE case_id=NEW.case_id AND state_id=NEW.state_id)
BEGIN SELECT RAISE(ABORT,'STATE_INSERT_CONFLICT'); END;
CREATE TRIGGER trg_state_no_delete BEFORE DELETE ON case_states BEGIN SELECT RAISE(ABORT,'STATE_DELETE_FORBIDDEN'); END;
