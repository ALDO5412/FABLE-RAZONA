-- Preserve existing historical events; remove only duplicate triggers prospectively.
-- The general triggers record SYSTEM_TRIGGER honestly (not an authenticated human).
DROP TRIGGER IF EXISTS trg_synthetic_state_insert;
DROP TRIGGER IF EXISTS trg_synthetic_state_update;
