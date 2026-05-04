-- ============================================================================
-- futbolytics — Supabase schema
-- Run in Supabase SQL Editor or via `supabase db push`
-- ============================================================================

-- Enable UUID extension (built-in in Supabase)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. leagues
-- ============================================================================
CREATE TABLE IF NOT EXISTS leagues (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        VARCHAR(100) NOT NULL UNIQUE,
    country_code VARCHAR(2) NOT NULL,
    tier        INT NOT NULL CHECK (tier >= 1),
    type        VARCHAR(20) NOT NULL CHECK (type IN ('league', 'cup')),
    logo_url    VARCHAR(255),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. teams
-- ============================================================================
CREATE TABLE IF NOT EXISTS teams (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug              VARCHAR(100) NOT NULL UNIQUE,
    short_code        VARCHAR(10) NOT NULL,
    country_code      VARCHAR(2) NOT NULL,
    founded_year      INT,
    stadium_name      VARCHAR(100),
    stadium_capacity  INT,
    logo_url          VARCHAR(255),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. countries
-- ============================================================================
CREATE TABLE IF NOT EXISTS countries (
    code        VARCHAR(2) PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    flag_url    VARCHAR(255)
);

-- ============================================================================
-- 4. positions
-- ============================================================================
CREATE TABLE IF NOT EXISTS positions (
    code        VARCHAR(5) PRIMARY KEY,
    label       VARCHAR(50) NOT NULL,
    sort_order  INT NOT NULL
);

-- ============================================================================
-- 5. translations (generic key/value i18n table)
-- ============================================================================
CREATE TABLE IF NOT EXISTS translations (
    key     VARCHAR(255) NOT NULL,
    locale  VARCHAR(5)   NOT NULL,
    value   TEXT         NOT NULL,
    PRIMARY KEY (key, locale)
);

-- ============================================================================
-- 6. league_translations
-- ============================================================================
CREATE TABLE IF NOT EXISTS league_translations (
    league_id   UUID         NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    locale      VARCHAR(5)   NOT NULL,
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    PRIMARY KEY (league_id, locale)
);

-- ============================================================================
-- 7. team_translations
-- ============================================================================
CREATE TABLE IF NOT EXISTS team_translations (
    team_id     UUID         NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    locale      VARCHAR(5)   NOT NULL,
    name        VARCHAR(100) NOT NULL,
    short_name  VARCHAR(50),
    PRIMARY KEY (team_id, locale)
);

-- ============================================================================
-- 8. seasons
-- ============================================================================
CREATE TABLE IF NOT EXISTS seasons (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    league_id   UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    name        VARCHAR(50) NOT NULL,
    year_start  INT NOT NULL,
    year_end    INT NOT NULL,
    is_current  BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT seasons_year_range CHECK (year_start <= year_end)
);

-- ============================================================================
-- 9. fixtures
-- ============================================================================
CREATE TABLE IF NOT EXISTS fixtures (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id     UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    home_team_id  UUID NOT NULL REFERENCES teams(id),
    away_team_id  UUID NOT NULL REFERENCES teams(id),
    match_date    TIMESTAMPTZ NOT NULL,
    round         INT NOT NULL,
    stadium_id    UUID,  -- FK deferred for future stadiums table
    status        VARCHAR(20) NOT NULL DEFAULT 'scheduled'
                  CHECK (status IN ('scheduled', 'live', 'finished', 'postponed', 'cancelled')),
    home_score    INT,
    away_score    INT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fixtures_different_teams CHECK (home_team_id != away_team_id)
);

-- ============================================================================
-- 10. players
-- ============================================================================
CREATE TABLE IF NOT EXISTS players (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            VARCHAR(100) NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,
    date_of_birth   DATE,
    nationality     VARCHAR(2) NOT NULL REFERENCES countries(code),
    height_cm       INT,
    weight_kg       INT,
    photo_url       VARCHAR(255),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 11. player_team_seasons
-- ============================================================================
CREATE TABLE IF NOT EXISTS player_team_seasons (
    player_id       UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    team_id         UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    season_id       UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    shirt_number    INT,
    position_code   VARCHAR(5) NOT NULL REFERENCES positions(code),
    is_current      BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY (player_id, team_id, season_id)
);

-- ============================================================================
-- Indexes
-- ============================================================================

-- leagues
CREATE INDEX IF NOT EXISTS idx_leagues_country_tier ON leagues (country_code, tier);
CREATE INDEX IF NOT EXISTS idx_leagues_slug ON leagues (slug);

-- teams
CREATE INDEX IF NOT EXISTS idx_teams_country_code ON teams (country_code);
CREATE INDEX IF NOT EXISTS idx_teams_slug ON teams (slug);

-- fixtures
CREATE INDEX IF NOT EXISTS idx_fixtures_season_date ON fixtures (season_id, match_date);
CREATE INDEX IF NOT EXISTS idx_fixtures_home_team ON fixtures (home_team_id);
CREATE INDEX IF NOT EXISTS idx_fixtures_away_team ON fixtures (away_team_id);
CREATE INDEX IF NOT EXISTS idx_fixtures_status_date ON fixtures (status, match_date);

-- translations
CREATE INDEX IF NOT EXISTS idx_translations_key ON translations (key);
CREATE INDEX IF NOT EXISTS idx_translations_locale ON translations (locale);

-- league_translations
CREATE INDEX IF NOT EXISTS idx_league_translations_locale ON league_translations (locale);

-- team_translations
CREATE INDEX IF NOT EXISTS idx_team_translations_locale ON team_translations (locale);

-- seasons
CREATE INDEX IF NOT EXISTS idx_seasons_league ON seasons (league_id);
CREATE INDEX IF NOT EXISTS idx_seasons_current ON seasons (is_current) WHERE is_current = true;

-- players
CREATE INDEX IF NOT EXISTS idx_players_slug ON players (slug);
CREATE INDEX IF NOT EXISTS idx_players_nationality ON players (nationality);

-- player_team_seasons
CREATE INDEX IF NOT EXISTS idx_pts_team ON player_team_seasons (team_id);
CREATE INDEX IF NOT EXISTS idx_pts_player ON player_team_seasons (player_id);
CREATE INDEX IF NOT EXISTS idx_pts_current ON player_team_seasons (is_current) WHERE is_current = true;

-- ============================================================================
-- updated_at trigger helper
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_leagues_updated_at
    BEFORE UPDATE ON leagues
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_teams_updated_at
    BEFORE UPDATE ON teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_fixtures_updated_at
    BEFORE UPDATE ON fixtures
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_players_updated_at
    BEFORE UPDATE ON players
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- RLS policies (placeholder — enable per-table when auth is configured)
-- ============================================================================
-- ALTER TABLE leagues ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE translations ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE league_translations ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE team_translations ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE seasons ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE fixtures ENABLE ROW LEVEL SECURITY;

-- Example public-read policy (uncomment when ready):
-- CREATE POLICY "leagues_public_read" ON leagues FOR SELECT USING (true);

