-- ============================================================================
-- 010_schema_cleanup: drop empty tables, add sync tables, fix constraints
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Add sync tracking tables
-- ---------------------------------------------------------------------------
CREATE TABLE sync_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source VARCHAR(50) NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  rows_inserted INT DEFAULT 0,
  rows_updated INT DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'running',
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sync_log_source ON sync_log(source);
CREATE INDEX idx_sync_log_started ON sync_log(started_at DESC);

COMMENT ON TABLE sync_log IS 'Tracks each data sync run: source, timing, row counts, status';
COMMENT ON COLUMN sync_log.source IS 'Adapter name: promiedos-hc, promiedos-gea, etc.';
COMMENT ON COLUMN sync_log.status IS 'running, success, error, timeout';

CREATE TABLE source_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source VARCHAR(50) NOT NULL,
  entity_type VARCHAR(20) NOT NULL,
  external_id VARCHAR(100) NOT NULL,
  internal_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source, entity_type, external_id)
);

CREATE INDEX idx_source_mappings_internal ON source_mappings(internal_id);
CREATE INDEX idx_source_mappings_source ON source_mappings(source, entity_type);

COMMENT ON TABLE source_mappings IS 'Maps external IDs (Promiedos team codes, etc.) to our internal UUIDs';
COMMENT ON COLUMN source_mappings.source IS 'promiedos';
COMMENT ON COLUMN source_mappings.entity_type IS 'team, fixture, player';
COMMENT ON COLUMN source_mappings.external_id IS 'External identifier (e.g. igi for River in Promiedos)';

-- ---------------------------------------------------------------------------
-- 2. Drop empty/unused tables
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS fixture_tv;
DROP TABLE IF EXISTS lineups;
DROP TABLE IF EXISTS player_season_stats;
DROP TABLE IF EXISTS translations;

-- ---------------------------------------------------------------------------
-- 3. Fix team_season_stats.group_name → NOT NULL
--    (first set NULL rows to 'unknown', then add constraint)
-- ---------------------------------------------------------------------------
UPDATE team_season_stats SET group_name = 'unknown' WHERE group_name IS NULL;
ALTER TABLE team_season_stats ALTER COLUMN group_name SET NOT NULL;
ALTER TABLE team_season_stats ALTER COLUMN group_name SET DEFAULT 'unknown';

-- ---------------------------------------------------------------------------
-- 4. Remove redundant unique constraint on player_team_seasons
--    (PK already covers these columns)
-- ---------------------------------------------------------------------------
ALTER TABLE player_team_seasons DROP CONSTRAINT IF EXISTS uq_player_team_season;
