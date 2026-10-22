-- Candidate only. Apply to isolated staging after checking its effective schema.
-- Preserve historical audit events; reject future identity changes and 2 -> 2 writes.
CREATE TRIGGER IF NOT EXISTS trg_case_states_revision_guard
BEFORE UPDATE ON case_states
WHEN NEW.case_id IS NOT OLD.case_id
  OR NEW.state_id IS NOT OLD.state_id
  OR typeof(NEW.version) != 'integer'
  OR NEW.version != OLD.version + 1
BEGIN
  SELECT RAISE(ABORT, 'STATE_REVISION_CONFLICT');
END;
