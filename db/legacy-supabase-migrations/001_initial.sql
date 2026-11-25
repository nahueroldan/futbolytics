-- ============================================================================
-- futbolytics — Supabase schema + seed data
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
-- 3. translations (generic key/value i18n table)
-- ============================================================================
CREATE TABLE IF NOT EXISTS translations (
    key     VARCHAR(255) NOT NULL,
    locale  VARCHAR(5)   NOT NULL,
    value   TEXT         NOT NULL,
    PRIMARY KEY (key, locale)
);

-- ============================================================================
-- 4. league_translations
-- ============================================================================
CREATE TABLE IF NOT EXISTS league_translations (
    league_id   UUID         NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    locale      VARCHAR(5)   NOT NULL,
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    PRIMARY KEY (league_id, locale)
);

-- ============================================================================
-- 5. team_translations
-- ============================================================================
CREATE TABLE IF NOT EXISTS team_translations (
    team_id     UUID         NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    locale      VARCHAR(5)   NOT NULL,
    name        VARCHAR(100) NOT NULL,
    short_name  VARCHAR(50),
    PRIMARY KEY (team_id, locale)
);

-- ============================================================================
-- 6. seasons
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
-- 7. fixtures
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

-- ============================================================================
-- SEED DATA
-- ============================================================================

-- --- Leagues ---
INSERT INTO leagues (id, slug, country_code, tier, type, logo_url) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'liga-profesional', 'AR', 1, 'league', '/logos/liga-profesional.png'),
    ('a0000000-0000-0000-0000-000000000002', 'premier-league',   'GB', 1, 'league', '/logos/premier-league.png'),
    ('a0000000-0000-0000-0000-000000000003', 'la-liga',          'ES', 1, 'league', '/logos/la-liga.png');

-- --- Teams ---
INSERT INTO teams (id, slug, short_code, country_code, founded_year, stadium_name, stadium_capacity, logo_url) VALUES
    ('b0000000-0000-0000-0000-000000000001', 'boca-juniors',   'BOC', 'AR', 1905, 'La Bombonera',       54000, '/logos/boca-juniors.png'),
    ('b0000000-0000-0000-0000-000000000002', 'river-plate',    'RIV', 'AR', 1901, 'El Monumental',      83196, '/logos/river-plate.png'),
    ('b0000000-0000-0000-0000-000000000003', 'manchester-city','MCI', 'GB', 1880, 'Etihad Stadium',     53400, '/logos/manchester-city.png'),
    ('b0000000-0000-0000-0000-000000000004', 'real-madrid',    'RMA', 'ES', 1902, 'Santiago Bernabeu',  81044, '/logos/real-madrid.png'),
    ('b0000000-0000-0000-0000-000000000005', 'barcelona',      'BAR', 'ES', 1899, 'Camp Nou',           99354, '/logos/barcelona.png'),
    ('b0000000-0000-0000-0000-000000000006', 'juventus',       'JUV', 'IT', 1897, 'Allianz Stadium',    41507, '/logos/juventus.png');

-- --- League translations ---
INSERT INTO league_translations (league_id, locale, name, description) VALUES
    -- Liga Profesional Argentina
    ('a0000000-0000-0000-0000-000000000001', 'es', 'Liga Profesional',   'Primera división del fútbol argentino'),
    ('a0000000-0000-0000-0000-000000000001', 'en', 'Professional League', 'Top division of Argentine football'),
    ('a0000000-0000-0000-0000-000000000001', 'pt', 'Liga Profissional',  'Primeira divisão do futebol argentino'),
    -- Premier League
    ('a0000000-0000-0000-0000-000000000002', 'es', 'Premier League',     'Primera división del fútbol inglés'),
    ('a0000000-0000-0000-0000-000000000002', 'en', 'Premier League',     'Top division of English football'),
    ('a0000000-0000-0000-0000-000000000002', 'pt', 'Premier League',     'Primeira divisão do futebol inglês'),
    -- La Liga
    ('a0000000-0000-0000-0000-000000000003', 'es', 'La Liga',            'Primera división del fútbol español'),
    ('a0000000-0000-0000-0000-000000000003', 'en', 'La Liga',            'Top division of Spanish football'),
    ('a0000000-0000-0000-0000-000000000003', 'pt', 'La Liga',            'Primeira divisão do futebol espanhol');

-- --- Team translations ---
INSERT INTO team_translations (team_id, locale, name, short_name) VALUES
    -- Boca Juniors
    ('b0000000-0000-0000-0000-000000000001', 'es', 'Boca Juniors', 'Boca'),
    ('b0000000-0000-0000-0000-000000000001', 'en', 'Boca Juniors', 'Boca'),
    ('b0000000-0000-0000-0000-000000000001', 'pt', 'Boca Juniors', 'Boca'),
    -- River Plate
    ('b0000000-0000-0000-0000-000000000002', 'es', 'River Plate', 'River'),
    ('b0000000-0000-0000-0000-000000000002', 'en', 'River Plate', 'River'),
    ('b0000000-0000-0000-0000-000000000002', 'pt', 'River Plate', 'River'),
    -- Manchester City
    ('b0000000-0000-0000-0000-000000000003', 'es', 'Manchester City', 'Man City'),
    ('b0000000-0000-0000-0000-000000000003', 'en', 'Manchester City', 'Man City'),
    ('b0000000-0000-0000-0000-000000000003', 'pt', 'Manchester City', 'Man City'),
    -- Real Madrid
    ('b0000000-0000-0000-0000-000000000004', 'es', 'Real Madrid', 'Real Madrid'),
    ('b0000000-0000-0000-0000-000000000004', 'en', 'Real Madrid', 'Real Madrid'),
    ('b0000000-0000-0000-0000-000000000004', 'pt', 'Real Madrid', 'Real Madrid'),
    -- Barcelona
    ('b0000000-0000-0000-0000-000000000005', 'es', 'Barcelona', 'Barça'),
    ('b0000000-0000-0000-0000-000000000005', 'en', 'Barcelona', 'Barça'),
    ('b0000000-0000-0000-0000-000000000005', 'pt', 'Barcelona', 'Barça'),
    -- Juventus
    ('b0000000-0000-0000-0000-000000000006', 'es', 'Juventus', 'Juve'),
    ('b0000000-0000-0000-0000-000000000006', 'en', 'Juventus', 'Juve'),
    ('b0000000-0000-0000-0000-000000000006', 'pt', 'Juventus', 'Juve');

-- --- Generic translations ---
INSERT INTO translations (key, locale, value) VALUES
    ('common.home',       'es', 'Inicio'),
    ('common.home',       'en', 'Home'),
    ('common.home',       'pt', 'Início'),
    ('common.leagues',    'es', 'Ligas'),
    ('common.leagues',    'en', 'Leagues'),
    ('common.leagues',    'pt', 'Ligas'),
    ('common.teams',      'es', 'Equipos'),
    ('common.teams',      'en', 'Teams'),
    ('common.teams',      'pt', 'Equipes'),
    ('common.fixtures',   'es', 'Partidos'),
    ('common.fixtures',   'en', 'Fixtures'),
    ('common.fixtures',   'pt', 'Jogos'),
    ('common.standings',  'es', 'Tabla de posiciones'),
    ('common.standings',  'en', 'Standings'),
    ('common.standings',  'pt', 'Classificação'),
    ('status.scheduled',  'es', 'Programado'),
    ('status.scheduled',  'en', 'Scheduled'),
    ('status.scheduled',  'pt', 'Agendado'),
    ('status.live',       'es', 'En vivo'),
    ('status.live',       'en', 'Live'),
    ('status.live',       'pt', 'Ao vivo'),
    ('status.finished',   'es', 'Finalizado'),
    ('status.finished',   'en', 'Finished'),
    ('status.finished',   'pt', 'Finalizado'),
    ('status.postponed',  'es', 'Postergado'),
    ('status.postponed',  'en', 'Postponed'),
    ('status.postponed',  'pt', 'Adiado'),
    ('status.cancelled',  'es', 'Cancelado'),
    ('status.cancelled',  'en', 'Cancelled'),
    ('status.cancelled',  'pt', 'Cancelado');

-- --- Seasons (one current per league) ---
INSERT INTO seasons (id, league_id, name, year_start, year_end, is_current) VALUES
    ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '2025', 2025, 2025, true),
    ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', '2025-2026', 2025, 2026, true),
    ('c0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000003', '2025-2026', 2025, 2026, true);

-- --- Fixtures (4 sample matches) ---
INSERT INTO fixtures (id, season_id, home_team_id, away_team_id, match_date, round, status, home_score, away_score) VALUES
    -- Liga Profesional — Jornada 1
    ('d0000000-0000-0000-0000-000000000001',
     'c0000000-0000-0000-0000-000000000001',
     'b0000000-0000-0000-0000-000000000001',  -- Boca Juniors (home)
     'b0000000-0000-0000-0000-000000000002',  -- River Plate (away)
     '2025-07-20T21:00:00Z', 1, 'finished', 2, 1),

    ('d0000000-0000-0000-0000-000000000002',
     'c0000000-0000-0000-0000-000000000001',
     'b0000000-0000-0000-0000-000000000002',  -- River Plate (home)
     'b0000000-0000-0000-0000-000000000001',  -- Boca Juniors (away)
     '2025-12-14T19:30:00Z', 18, 'scheduled', NULL, NULL),

    -- Premier League — Jornada 1
    ('d0000000-0000-0000-0000-000000000003',
     'c0000000-0000-0000-0000-000000000002',
     'b0000000-0000-0000-0000-000000000003',  -- Man City (home)
     'b0000000-0000-0000-0000-000000000004',  -- Real Madrid (away) — friendly example
     '2025-08-16T15:00:00Z', 1, 'finished', 3, 0),

    ('d0000000-0000-0000-0000-000000000004',
     'c0000000-0000-0000-0000-000000000002',
     'b0000000-0000-0000-0000-000000000004',  -- Real Madrid (home)
     'b0000000-0000-0000-0000-000000000005',  -- Barcelona (away)
     '2025-10-25T20:00:00Z', 9, 'scheduled', NULL, NULL);
