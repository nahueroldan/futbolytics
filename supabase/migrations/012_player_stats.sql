-- ============================================================================
-- 012_player_stats: add player statistics per season
-- ============================================================================
CREATE TABLE player_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  season_id UUID NOT NULL REFERENCES seasons(id),
  stat_type VARCHAR(30) NOT NULL CHECK (stat_type IN ('goals', 'assists', 'yellow_cards', 'red_cards', 'tackles')),
  value INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (player_id, season_id, stat_type)
);

CREATE INDEX idx_player_stats_season_type ON player_stats(season_id, stat_type, value DESC);
CREATE INDEX idx_player_stats_player ON player_stats(player_id);

CREATE TRIGGER trg_player_stats_updated_at
  BEFORE UPDATE ON player_stats
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE player_stats IS 'Player statistics per season (goals, assists, cards, tackles)';
