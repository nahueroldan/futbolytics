-- OBSOLETO: la fuente de verdad es db/migrations
-- ============================================================================
-- Futbolytics Schema — generated from live database
-- Generated: 2026-05-05
-- Tables: 20
-- ============================================================================

-- ============================================================================
-- Extensions
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- countries
-- ============================================================================

CREATE TABLE countries (
  code VARCHAR(2) NOT NULL,
  name VARCHAR(100) NOT NULL,
  flag_url VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT countries_pkey PRIMARY KEY (code)
);

CREATE TRIGGER update_countries_updated_at BEFORE UPDATE ON public.countries FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- country_translations
-- ============================================================================

CREATE TABLE country_translations (
  country_code VARCHAR(2) NOT NULL,
  locale VARCHAR(5) NOT NULL,
  name VARCHAR(100) NOT NULL,
  CONSTRAINT country_translations_pkey PRIMARY KEY (country_code, locale),
  CONSTRAINT country_translations_country_code_fkey FOREIGN KEY (country_code) REFERENCES countries(code) ON DELETE CASCADE
);

-- ============================================================================
-- fixture_tv
-- ============================================================================

CREATE TABLE fixture_tv (
  fixture_id UUID NOT NULL,
  tv_channel_id UUID NOT NULL,
  CONSTRAINT fixture_tv_pkey PRIMARY KEY (fixture_id, tv_channel_id),
  CONSTRAINT fixture_tv_fixture_id_fkey FOREIGN KEY (fixture_id) REFERENCES fixtures(id) ON DELETE CASCADE,
  CONSTRAINT fixture_tv_tv_channel_id_fkey FOREIGN KEY (tv_channel_id) REFERENCES tv_channels(id) ON DELETE CASCADE
);

CREATE INDEX idx_fixture_tv_channel ON public.fixture_tv USING btree (tv_channel_id);
CREATE INDEX idx_fixture_tv_fixture ON public.fixture_tv USING btree (fixture_id);

-- ============================================================================
-- fixtures
-- ============================================================================

CREATE TABLE fixtures (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL,
  home_team_id UUID NOT NULL,
  away_team_id UUID NOT NULL,
  match_date TIMESTAMPTZ NOT NULL,
  round INT4 NOT NULL,
  stadium_id UUID,
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
  home_score INT4,
  away_score INT4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  referee_id UUID,
  minute INT4,
  attendance INT4,
  CONSTRAINT fixtures_pkey PRIMARY KEY (id),
  CONSTRAINT fixtures_away_team_id_fkey FOREIGN KEY (away_team_id) REFERENCES teams(id),
  CONSTRAINT fixtures_home_team_id_fkey FOREIGN KEY (home_team_id) REFERENCES teams(id),
  CONSTRAINT fixtures_referee_id_fkey FOREIGN KEY (referee_id) REFERENCES referees(id),
  CONSTRAINT fixtures_season_id_fkey FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE,
  CONSTRAINT fixtures_attendance_check CHECK ((attendance >= 0)),
  CONSTRAINT fixtures_different_teams CHECK ((home_team_id <> away_team_id)),
  CONSTRAINT fixtures_minute_check CHECK ((minute >= 0)),
  CONSTRAINT fixtures_status_check CHECK (((status)::text = ANY ((ARRAY['scheduled'::character varying, 'live'::character varying, 'finished'::character varying, 'postponed'::character varying, 'cancelled'::character varying])::text[])))
);

CREATE INDEX idx_fixtures_away_team ON public.fixtures USING btree (away_team_id);
CREATE INDEX idx_fixtures_home_team ON public.fixtures USING btree (home_team_id);
CREATE INDEX idx_fixtures_minute ON public.fixtures USING btree (minute) WHERE (minute IS NOT NULL);
CREATE INDEX idx_fixtures_referee ON public.fixtures USING btree (referee_id);
CREATE INDEX idx_fixtures_season_date ON public.fixtures USING btree (season_id, match_date);
CREATE INDEX idx_fixtures_stadium ON public.fixtures USING btree (stadium_id);
CREATE INDEX idx_fixtures_status_date ON public.fixtures USING btree (status, match_date);

CREATE TRIGGER trg_fixtures_updated_at BEFORE UPDATE ON public.fixtures FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- league_translations
-- ============================================================================

CREATE TABLE league_translations (
  league_id UUID NOT NULL,
  locale VARCHAR(5) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  CONSTRAINT league_translations_pkey PRIMARY KEY (league_id, locale),
  CONSTRAINT league_translations_league_id_fkey FOREIGN KEY (league_id) REFERENCES leagues(id) ON DELETE CASCADE
);

CREATE INDEX idx_league_translations_locale ON public.league_translations USING btree (locale);

-- ============================================================================
-- leagues
-- ============================================================================

CREATE TABLE leagues (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  slug VARCHAR(100) NOT NULL,
  country_code VARCHAR(2) NOT NULL,
  tier INT4 NOT NULL,
  type VARCHAR(20) NOT NULL,
  logo_url VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT leagues_pkey PRIMARY KEY (id),
  CONSTRAINT leagues_slug_key UNIQUE (slug),
  CONSTRAINT fk_leagues_country FOREIGN KEY (country_code) REFERENCES countries(code),
  CONSTRAINT leagues_tier_check CHECK ((tier >= 1)),
  CONSTRAINT leagues_type_check CHECK (((type)::text = ANY ((ARRAY['league'::character varying, 'cup'::character varying])::text[])))
);

CREATE INDEX idx_leagues_country_tier ON public.leagues USING btree (country_code, tier);
CREATE INDEX idx_leagues_slug ON public.leagues USING btree (slug);

CREATE TRIGGER trg_leagues_updated_at BEFORE UPDATE ON public.leagues FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- lineups
-- ============================================================================

CREATE TABLE lineups (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  fixture_id UUID NOT NULL,
  team_id UUID NOT NULL,
  player_id UUID NOT NULL,
  is_starter BOOL NOT NULL DEFAULT false,
  shirt_number INT4,
  captain BOOL NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  position VARCHAR(5) NOT NULL,
  CONSTRAINT lineups_pkey PRIMARY KEY (id),
  CONSTRAINT lineups_fixture_id_fkey FOREIGN KEY (fixture_id) REFERENCES fixtures(id) ON DELETE CASCADE,
  CONSTRAINT lineups_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id),
  CONSTRAINT lineups_position_code_fkey FOREIGN KEY (position) REFERENCES positions(code),
  CONSTRAINT lineups_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id)
);

CREATE INDEX idx_lineups_fixture ON public.lineups USING btree (fixture_id);
CREATE INDEX idx_lineups_player ON public.lineups USING btree (player_id);
CREATE INDEX idx_lineups_position ON public.lineups USING btree ("position");
CREATE INDEX idx_lineups_team ON public.lineups USING btree (team_id);

-- ============================================================================
-- match_events
-- ============================================================================

CREATE TABLE match_events (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  fixture_id UUID NOT NULL,
  team_id UUID NOT NULL,
  player_id UUID,
  type VARCHAR(30) NOT NULL,
  minute INT4 NOT NULL,
  minute_extra INT4,
  assist_player_id UUID,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT match_events_pkey PRIMARY KEY (id),
  CONSTRAINT match_events_assist_player_id_fkey FOREIGN KEY (assist_player_id) REFERENCES players(id),
  CONSTRAINT match_events_fixture_id_fkey FOREIGN KEY (fixture_id) REFERENCES fixtures(id) ON DELETE CASCADE,
  CONSTRAINT match_events_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id),
  CONSTRAINT match_events_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  CONSTRAINT match_events_minute_check CHECK ((minute >= 0)),
  CONSTRAINT match_events_minute_extra_check CHECK ((minute_extra >= 0)),
  CONSTRAINT match_events_type_check CHECK (((type)::text = ANY ((ARRAY['goal'::character varying, 'own_goal'::character varying, 'yellow_card'::character varying, 'red_card'::character varying, 'second_yellow'::character varying, 'substitution_in'::character varying, 'substitution_out'::character varying, 'var_penalty'::character varying, 'penalty_missed'::character varying])::text[])))
);

CREATE INDEX idx_match_events_fixture ON public.match_events USING btree (fixture_id);
CREATE INDEX idx_match_events_minute ON public.match_events USING btree (minute);
CREATE INDEX idx_match_events_player ON public.match_events USING btree (player_id);
CREATE INDEX idx_match_events_team ON public.match_events USING btree (team_id);
CREATE INDEX idx_match_events_type ON public.match_events USING btree (type);

-- ============================================================================
-- player_season_stats
-- ============================================================================

CREATE TABLE player_season_stats (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL,
  season_id UUID NOT NULL,
  goals INT4 NOT NULL DEFAULT 0,
  assists INT4 NOT NULL DEFAULT 0,
  yellow_cards INT4 NOT NULL DEFAULT 0,
  red_cards INT4 NOT NULL DEFAULT 0,
  minutes_played INT4 NOT NULL DEFAULT 0,
  matches_started INT4 NOT NULL DEFAULT 0,
  matches_substituted_in INT4 NOT NULL DEFAULT 0,
  matches_substituted_out INT4 NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT player_season_stats_pkey PRIMARY KEY (id),
  CONSTRAINT player_season_stats_player_id_season_id_key UNIQUE (player_id, season_id),
  CONSTRAINT player_season_stats_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id),
  CONSTRAINT player_season_stats_season_id_fkey FOREIGN KEY (season_id) REFERENCES seasons(id)
);

CREATE INDEX idx_player_season_stats_player ON public.player_season_stats USING btree (player_id);
CREATE INDEX idx_player_season_stats_season ON public.player_season_stats USING btree (season_id);

CREATE TRIGGER trg_player_season_stats_updated_at BEFORE UPDATE ON public.player_season_stats FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- player_team_seasons
-- ============================================================================

CREATE TABLE player_team_seasons (
  player_id UUID NOT NULL,
  team_id UUID NOT NULL,
  season_id UUID NOT NULL,
  shirt_number INT4,
  position_code VARCHAR(5),
  joined_date DATE,
  left_date DATE,
  is_current BOOL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT player_team_seasons_pkey PRIMARY KEY (player_id, team_id, season_id),
  CONSTRAINT uq_player_team_season UNIQUE (player_id, team_id, season_id),
  CONSTRAINT player_team_seasons_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  CONSTRAINT player_team_seasons_position_code_fkey FOREIGN KEY (position_code) REFERENCES positions(code),
  CONSTRAINT player_team_seasons_season_id_fkey FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE,
  CONSTRAINT player_team_seasons_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
);

CREATE INDEX idx_pts_current ON public.player_team_seasons USING btree (is_current);
CREATE INDEX idx_pts_season ON public.player_team_seasons USING btree (season_id);
CREATE INDEX idx_pts_team ON public.player_team_seasons USING btree (team_id);

-- ============================================================================
-- players
-- ============================================================================

CREATE TABLE players (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  slug VARCHAR(150) NOT NULL,
  team_id UUID NOT NULL,
  name VARCHAR(150) NOT NULL,
  shirt_number INT4,
  date_of_birth DATE,
  nationality VARCHAR(2) NOT NULL DEFAULT 'AR',
  photo_url VARCHAR(255),
  height_cm INT4,
  weight_kg INT4,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  position VARCHAR(5),
  CONSTRAINT players_pkey PRIMARY KEY (id),
  CONSTRAINT players_slug_key UNIQUE (slug),
  CONSTRAINT fk_players_nationality FOREIGN KEY (nationality) REFERENCES countries(code),
  CONSTRAINT players_position_code_fkey FOREIGN KEY (position) REFERENCES positions(code),
  CONSTRAINT players_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
  CONSTRAINT players_height_cm_check CHECK (((height_cm >= 150) AND (height_cm <= 210))),
  CONSTRAINT players_shirt_number_check CHECK (((shirt_number >= 1) AND (shirt_number <= 99))),
  CONSTRAINT players_weight_kg_check CHECK (((weight_kg >= 50) AND (weight_kg <= 110)))
);

CREATE INDEX idx_players_nationality ON public.players USING btree (nationality);
CREATE INDEX idx_players_position ON public.players USING btree ("position");
CREATE INDEX idx_players_slug ON public.players USING btree (slug);
CREATE INDEX idx_players_team ON public.players USING btree (team_id);
CREATE INDEX idx_players_team_slug ON public.players USING btree (team_id, slug);

CREATE TRIGGER trg_players_updated_at BEFORE UPDATE ON public.players FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- position_translations
-- ============================================================================

CREATE TABLE position_translations (
  position_code VARCHAR(5) NOT NULL,
  locale VARCHAR(5) NOT NULL,
  label VARCHAR(50) NOT NULL,
  CONSTRAINT position_translations_pkey PRIMARY KEY (position_code, locale),
  CONSTRAINT position_translations_position_code_fkey FOREIGN KEY (position_code) REFERENCES positions(code) ON DELETE CASCADE
);

-- ============================================================================
-- positions
-- ============================================================================

CREATE TABLE positions (
  code VARCHAR(5) NOT NULL,
  label VARCHAR(50) NOT NULL,
  description VARCHAR(255),
  sort_order INT4 NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT positions_pkey PRIMARY KEY (code)
);

-- ============================================================================
-- referees
-- ============================================================================

CREATE TABLE referees (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  nationality VARCHAR(2) NOT NULL DEFAULT 'AR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT referees_pkey PRIMARY KEY (id),
  CONSTRAINT fk_referees_country FOREIGN KEY (nationality) REFERENCES countries(code)
);

CREATE INDEX idx_referees_nationality ON public.referees USING btree (nationality);

-- ============================================================================
-- seasons
-- ============================================================================

CREATE TABLE seasons (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  league_id UUID NOT NULL,
  name VARCHAR(50) NOT NULL,
  year_start INT4 NOT NULL,
  year_end INT4 NOT NULL,
  is_current BOOL NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT seasons_pkey PRIMARY KEY (id),
  CONSTRAINT seasons_league_id_fkey FOREIGN KEY (league_id) REFERENCES leagues(id) ON DELETE CASCADE,
  CONSTRAINT seasons_year_range CHECK ((year_start <= year_end))
);

CREATE INDEX idx_seasons_current ON public.seasons USING btree (is_current) WHERE (is_current = true);
CREATE INDEX idx_seasons_league ON public.seasons USING btree (league_id);

-- ============================================================================
-- stadiums
-- ============================================================================

CREATE TABLE stadiums (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  city VARCHAR(100) NOT NULL,
  capacity INT4 NOT NULL,
  country_code VARCHAR(2) NOT NULL DEFAULT 'AR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stadiums_pkey PRIMARY KEY (id),
  CONSTRAINT fk_stadiums_country FOREIGN KEY (country_code) REFERENCES countries(code),
  CONSTRAINT stadiums_capacity_check CHECK ((capacity > 0))
);

CREATE INDEX idx_stadiums_city ON public.stadiums USING btree (city);
CREATE INDEX idx_stadiums_country ON public.stadiums USING btree (country_code);

-- ============================================================================
-- team_season_stats
-- ============================================================================

CREATE TABLE team_season_stats (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL,
  season_id UUID NOT NULL,
  points INT4 NOT NULL DEFAULT 0,
  played INT4 NOT NULL DEFAULT 0,
  won INT4 NOT NULL DEFAULT 0,
  drawn INT4 NOT NULL DEFAULT 0,
  lost INT4 NOT NULL DEFAULT 0,
  goals_for INT4 NOT NULL DEFAULT 0,
  goals_against INT4 NOT NULL DEFAULT 0,
  goal_difference INT4,
  form JSONB DEFAULT '[]',
  home_played INT4 NOT NULL DEFAULT 0,
  home_won INT4 NOT NULL DEFAULT 0,
  home_drawn INT4 NOT NULL DEFAULT 0,
  home_lost INT4 NOT NULL DEFAULT 0,
  home_gf INT4 NOT NULL DEFAULT 0,
  home_ga INT4 NOT NULL DEFAULT 0,
  away_played INT4 NOT NULL DEFAULT 0,
  away_won INT4 NOT NULL DEFAULT 0,
  away_drawn INT4 NOT NULL DEFAULT 0,
  away_lost INT4 NOT NULL DEFAULT 0,
  away_gf INT4 NOT NULL DEFAULT 0,
  away_ga INT4 NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  group_name VARCHAR(10),
  CONSTRAINT team_season_stats_pkey PRIMARY KEY (id),
  CONSTRAINT team_season_stats_team_season_group_key UNIQUE (team_id, season_id, group_name),
  CONSTRAINT team_season_stats_season_id_fkey FOREIGN KEY (season_id) REFERENCES seasons(id),
  CONSTRAINT team_season_stats_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id)
);

CREATE INDEX idx_team_season_stats_group ON public.team_season_stats USING btree (group_name);
CREATE INDEX idx_team_season_stats_season ON public.team_season_stats USING btree (season_id);
CREATE INDEX idx_team_season_stats_team ON public.team_season_stats USING btree (team_id);

CREATE TRIGGER trg_team_season_stats_updated_at BEFORE UPDATE ON public.team_season_stats FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- teams
-- ============================================================================

CREATE TABLE teams (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  slug VARCHAR(100) NOT NULL,
  short_code VARCHAR(10) NOT NULL,
  country_code VARCHAR(2) NOT NULL,
  founded_year INT4,
  stadium_name VARCHAR(100),
  stadium_capacity INT4,
  logo_url VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  name VARCHAR(100),
  CONSTRAINT teams_pkey PRIMARY KEY (id),
  CONSTRAINT teams_slug_key UNIQUE (slug),
  CONSTRAINT fk_teams_country FOREIGN KEY (country_code) REFERENCES countries(code)
);

CREATE INDEX idx_teams_country_code ON public.teams USING btree (country_code);
CREATE INDEX idx_teams_slug ON public.teams USING btree (slug);

CREATE TRIGGER trg_teams_updated_at BEFORE UPDATE ON public.teams FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- translations
-- ============================================================================

CREATE TABLE translations (
  key VARCHAR(255) NOT NULL,
  locale VARCHAR(5) NOT NULL,
  value TEXT NOT NULL,
  CONSTRAINT translations_pkey PRIMARY KEY (key, locale)
);

CREATE INDEX idx_translations_key ON public.translations USING btree (key);
CREATE INDEX idx_translations_locale ON public.translations USING btree (locale);

-- ============================================================================
-- tv_channels
-- ============================================================================

CREATE TABLE tv_channels (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  country_code VARCHAR(2) NOT NULL DEFAULT 'AR',
  logo_url VARCHAR(255),
  streaming BOOL NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT tv_channels_pkey PRIMARY KEY (id)
);

CREATE INDEX idx_tv_channels_country ON public.tv_channels USING btree (country_code);


