-- Add group column to team_season_stats for zone A/B support
ALTER TABLE team_season_stats ADD COLUMN group_name VARCHAR(10);
CREATE INDEX idx_team_season_stats_group ON team_season_stats(group_name);

COMMENT ON COLUMN team_season_stats.group_name IS 'Group/zone identifier (A, B, acumulado)';
