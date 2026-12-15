-- FABLE RAZONA STAGING: synthetic state-change audit triggers.
-- These triggers record a technical actor only; the authenticated user identity
-- must be audited by the application before use with real cases.
-- No real case data is permitted.

CREATE TRIGGER IF NOT EXISTS trg_case_states_insert
AFTER INSERT ON case_states
BEGIN
  INSERT INTO audit_events (
    event_id, case_id, action, actor_sub, result, metadata_json
  ) VALUES (
    lower(hex(randomblob(16))),
    NEW.case_id,
    'CASE_STATE_CREATED',
    'SYSTEM_TRIGGER',
    'SUCCESS',
    json_object('state_id', NEW.state_id, 'version', NEW.version, 'source', 'sqlite_trigger')
  );
END;

CREATE TRIGGER IF NOT EXISTS trg_case_states_update
AFTER UPDATE ON case_states
BEGIN
  INSERT INTO audit_events (
    event_id, case_id, action, actor_sub, result, metadata_json
  ) VALUES (
    lower(hex(randomblob(16))),
    NEW.case_id,
    'CASE_STATE_UPDATED',
    'SYSTEM_TRIGGER',
    'SUCCESS',
    json_object(
      'state_id', NEW.state_id,
      'previous_version', OLD.version,
      'new_version', NEW.version,
      'source', 'sqlite_trigger'
    )
  );
END;
