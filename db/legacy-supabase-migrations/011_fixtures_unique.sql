-- ============================================================================
-- 011_fixtures_unique: add UNIQUE constraint for upsert ON CONFLICT
-- ============================================================================
ALTER TABLE fixtures ADD CONSTRAINT uq_fixtures_match
  UNIQUE (season_id, home_team_id, away_team_id, match_date);
