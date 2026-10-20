-- Atomic synthetic audit: SQLite triggers are in the same statement transaction.
-- No documents or live case data may be stored through synthetic endpoints.
CREATE TRIGGER IF NOT EXISTS trg_synthetic_state_insert
AFTER INSERT ON case_states
WHEN NEW.case_id LIKE 'TEST-%'
BEGIN
 INSERT INTO audit_events(event_id,case_id,action,actor_sub,result,metadata_json)
 VALUES(lower(hex(randomblob(16))),NEW.case_id,'SYNTHETIC_STATE_INSERT','access-authenticated','SUCCESS',
 json_object('state_id',NEW.state_id,'version',NEW.version));
END;
CREATE TRIGGER IF NOT EXISTS trg_synthetic_state_update
AFTER UPDATE ON case_states
WHEN NEW.case_id LIKE 'TEST-%'
BEGIN
 INSERT INTO audit_events(event_id,case_id,action,actor_sub,result,metadata_json)
 VALUES(lower(hex(randomblob(16))),NEW.case_id,'SYNTHETIC_STATE_UPDATE','access-authenticated','SUCCESS',
 json_object('state_id',NEW.state_id,'version',NEW.version));
END;
