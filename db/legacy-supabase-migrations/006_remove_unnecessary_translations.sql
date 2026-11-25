BEGIN;

-- Add name column to teams (was only in team_translations)
ALTER TABLE teams ADD COLUMN IF NOT EXISTS name VARCHAR(100);

-- Migrate existing names from team_translations (es locale as default)
UPDATE teams
SET name = tt.name
FROM team_translations tt
WHERE teams.id = tt.team_id
  AND tt.locale = 'es'
  AND teams.name IS NULL;

-- Drop player translations (proper nouns don't need translation)
DROP TABLE IF EXISTS player_translations CASCADE;

-- Drop team translations (club names are proper nouns)
DROP TABLE IF EXISTS team_translations CASCADE;

COMMIT;
