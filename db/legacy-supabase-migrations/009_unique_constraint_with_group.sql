-- Update unique constraint on team_season_stats to include group_name
-- This allows a team to have separate stats for Group A and Group B

-- Drop existing unique constraint (auto-generated name from inline UNIQUE)
DO $$
DECLARE
    constraint_name text;
BEGIN
    SELECT conname INTO constraint_name
    FROM pg_constraint
    WHERE conrelid = 'team_season_stats'::regclass
      AND contype = 'u'
      AND array_length(conkey, 1) = 2;

    IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE team_season_stats DROP CONSTRAINT %I', constraint_name);
        RAISE NOTICE 'Dropped constraint: %', constraint_name;
    END IF;
END $$;

-- Add new unique constraint including group_name
ALTER TABLE team_season_stats
    ADD CONSTRAINT team_season_stats_team_season_group_key
    UNIQUE (team_id, season_id, group_name);
