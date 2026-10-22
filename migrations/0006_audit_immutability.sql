-- Append-only audit within ordinary DML. DDL/administrator access remains trusted.
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE ON audit_events
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_AUDIT'); END;
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_events
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_AUDIT'); END;

CREATE TRIGGER trg_audit_no_replace BEFORE INSERT ON audit_events
WHEN EXISTS(SELECT 1 FROM audit_events WHERE event_id=NEW.event_id)
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_AUDIT'); END;

-- Link state events to the receipt being applied in this transaction. Legacy or
-- administrator writes without an operation remain explicitly SYSTEM_TRIGGER.
DROP TRIGGER trg_case_states_insert;
DROP TRIGGER trg_case_states_update;
CREATE TRIGGER trg_case_states_insert AFTER INSERT ON case_states
BEGIN
 INSERT INTO audit_events(event_id,case_id,action,actor_sub,result,metadata_json)
 VALUES(lower(hex(randomblob(16))),NEW.case_id,'CASE_STATE_CREATED',
 COALESCE((SELECT actor_sub FROM synthetic_operations WHERE case_id=NEW.case_id AND state_id=NEW.state_id AND expected_version=NEW.version-1),'SYSTEM_TRIGGER'),
 'SUCCESS',json_object('state_id',NEW.state_id,'version',NEW.version,'payload_sha256',NEW.payload_sha256,
 'operation_id',(SELECT operation_id FROM synthetic_operations WHERE case_id=NEW.case_id AND state_id=NEW.state_id AND expected_version=NEW.version-1)));
END;
CREATE TRIGGER trg_case_states_update AFTER UPDATE ON case_states
BEGIN
 INSERT INTO audit_events(event_id,case_id,action,actor_sub,result,metadata_json)
 VALUES(lower(hex(randomblob(16))),NEW.case_id,'CASE_STATE_UPDATED',
 COALESCE((SELECT actor_sub FROM synthetic_operations WHERE case_id=NEW.case_id AND state_id=NEW.state_id AND expected_version=NEW.version-1),'SYSTEM_TRIGGER'),
 'SUCCESS',json_object('state_id',NEW.state_id,'previous_version',OLD.version,'new_version',NEW.version,'payload_sha256',NEW.payload_sha256,
 'operation_id',(SELECT operation_id FROM synthetic_operations WHERE case_id=NEW.case_id AND state_id=NEW.state_id AND expected_version=NEW.version-1)));
END;
