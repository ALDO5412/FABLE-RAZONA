-- Append-only audit within ordinary DML. DDL/administrator access remains trusted.
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE ON audit_events
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_AUDIT'); END;
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_events
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_AUDIT'); END;

CREATE TRIGGER trg_audit_no_replace BEFORE INSERT ON audit_events
WHEN EXISTS(SELECT 1 FROM audit_events WHERE event_id=NEW.event_id)
BEGIN SELECT RAISE(ABORT,'IMMUTABLE_AUDIT'); END;
