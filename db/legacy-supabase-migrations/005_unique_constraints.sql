-- ============================================================================
-- futbolytics — Unique constraints (005_unique_constraints)
-- Prevents duplicate player-team-season rows
-- ============================================================================

BEGIN;

-- Add explicit unique constraint to player_team_seasons (PK already enforces this,
-- but the named constraint makes intent clear for tooling and documentation)
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'uq_player_team_season'
          AND table_name = 'player_team_seasons'
    ) THEN
        ALTER TABLE player_team_seasons
            ADD CONSTRAINT uq_player_team_season
            UNIQUE (player_id, team_id, season_id);
    END IF;
END $$;

-- Index for team+slug lookups (players.slug is globally unique, but most
-- lookups are scoped to a team)
CREATE INDEX IF NOT EXISTS idx_players_team_slug ON players(team_id, slug);

COMMIT;
