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

-- --- Countries ---
INSERT INTO countries (code, name, flag_url) VALUES
    ('AR', 'Argentina', '/flags/ar.png'),
    ('GB', 'United Kingdom', '/flags/gb.png'),
    ('ES', 'Spain', '/flags/es.png'),
    ('IT', 'Italy', '/flags/it.png'),
    ('BR', 'Brazil', '/flags/br.png'),
    ('FR', 'France', '/flags/fr.png'),
    ('DE', 'Germany', '/flags/de.png'),
    ('UY', 'Uruguay', '/flags/uy.png'),
    ('CO', 'Colombia', '/flags/co.png'),
    ('CL', 'Chile', '/flags/cl.png'),
    ('PY', 'Paraguay', '/flags/py.png');

-- --- Positions ---
INSERT INTO positions (code, label, sort_order) VALUES
    ('GK', 'Goalkeeper', 1),
    ('CB', 'Centre-Back', 2),
    ('LB', 'Left-Back', 3),
    ('RB', 'Right-Back', 4),
    ('DM', 'Defensive Midfielder', 5),
    ('CM', 'Central Midfielder', 6),
    ('AM', 'Attacking Midfielder', 7),
    ('LW', 'Left Winger', 8),
    ('RW', 'Right Winger', 9),
    ('ST', 'Striker', 10);

-- --- Players (River Plate squad - 25 players sample) ---
INSERT INTO players (id, slug, name, date_of_birth, nationality, height_cm, weight_kg, photo_url) VALUES
    ('e0000000-0000-0000-0000-000000000001', 'franco-armani', 'Franco Armani', '1986-12-18', 'AR', 189, 88, '/players/franco-armani.png'),
    ('e0000000-0000-0000-0000-000000000002', 'german-lux', 'Germán Lux', '1982-06-07', 'AR', 190, 85, '/players/german-lux.png'),
    ('e0000000-0000-0000-0000-000000000003', 'ezequiel-bulliaude', 'Ezequiel Bulliaude', '1999-12-08', 'AR', 183, 78, '/players/ezequiel-bulliaude.png'),
    ('e0000000-0000-0000-0000-000000000004', 'miguel-borja', 'Miguel Borja', '1993-01-26', 'CO', 176, 78, '/players/miguel-borja.png'),
    ('e0000000-0000-0000-0000-000000000005', 'pablo-solares', 'Pablo Solares', '2001-03-22', 'AR', 175, 70, '/players/pablo-solares.png'),
    ('e0000000-0000-0000-0000-000000000006', 'ignacio-scocco', 'Ignacio Scocco', '1985-12-04', 'AR', 180, 79, '/players/ignacio-scocco.png'),
    ('e0000000-0000-0000-0000-000000000007', 'nicolas-de-la-cruz', 'Nicolás de la Cruz', '1997-06-01', 'UY', 173, 68, '/players/nicolas-de-la-cruz.png'),
    ('e0000000-0000-0000-0000-000000000008', 'enzo-diaz', 'Enzo Díaz', '1995-12-13', 'AR', 175, 72, '/players/enzo-diaz.png'),
    ('e0000000-0000-0000-0000-000000000009', 'marco-di-cecco', 'Marco Di Cécco', '2000-02-14', 'AR', 178, 74, '/players/marco-di-cecco.png'),
    ('e0000000-0000-0000-0000-000000000010', 'agustin-sant-anna', 'Agustín Sant''Anna', '2002-04-18', 'UY', 176, 70, '/players/agustin-sant-anna.png'),
    ('e0000000-0000-0000-0000-000000000011', 'robert-rojas', 'Robert Rojas', '1996-04-22', 'PY', 182, 78, '/players/robert-rojas.png'),
    ('e0000000-0000-0000-0000-000000000012', 'pablo-maia', 'Pablo Maia', '2002-01-10', 'BR', 180, 75, '/players/pablo-maia.png'),
    ('e0000000-0000-0000-0000-000000000013', 'matias-kranevitter', 'Matías Kranevitter', '1993-05-21', 'AR', 185, 78, '/players/matias-kranevitter.png'),
    ('e0000000-0000-0000-0000-000000000014', 'facundo-colidio', 'Facundo Colidio', '2000-01-04', 'AR', 178, 73, '/players/facundo-colidio.png'),
    ('e0000000-0000-0000-0000-000000000015', 'manuel-lanzini', 'Manuel Lanzini', '1993-02-12', 'AR', 170, 65, '/players/manuel-lanzini.png'),
    ('e0000000-0000-0000-0000-000000000016', 'javier-pinola', 'Javier Pinola', '1983-02-24', 'AR', 180, 76, '/players/javier-pinola.png'),
    ('e0000000-0000-0000-0000-000000000017', 'leandro-gonzalez-pirez', 'Leandro González Pírez', '1992-02-24', 'AR', 186, 82, '/players/leandro-gonzalez-pirez.png'),
    ('e0000000-0000-0000-0000-000000000018', 'enrique-borja', 'Enrique Borja', '1998-08-15', 'AR', 184, 80, '/players/enrique-borja.png'),
    ('e0000000-0000-0000-0000-000000000019', 'santiago-simon', 'Santiago Simón', '2001-06-14', 'AR', 172, 67, '/players/santiago-simon.png'),
    ('e0000000-0000-0000-0000-000000000020', 'claudio-ecuria', 'Claudio Ecuría', '1998-03-09', 'AR', 177, 73, '/players/claudio-ecuria.png'),
    ('e0000000-0000-0000-0000-000000000021', 'andres-herrera', 'Andrés Herrera', '1996-07-22', 'CO', 174, 70, '/players/andres-herrera.png'),
    ('e0000000-0000-0000-0000-000000000022', 'miguel-tapias', 'Miguel Tapias', '1997-09-13', 'AR', 183, 79, '/players/miguel-tapias.png'),
    ('e0000000-0000-0000-0000-000000000023', 'rodrigo-aliendro', 'Rodrigo Aliendro', '1991-03-15', 'AR', 178, 74, '/players/rodrigo-aliendro.png'),
    ('e0000000-0000-0000-0000-000000000024', 'matias-suarez', 'Matías Suárez', '1988-05-09', 'AR', 174, 70, '/players/matias-suarez.png'),
    ('e0000000-0000-0000-0000-000000000025', 'salomon-rodriguez', 'Salomón Rodríguez', '1999-01-28', 'UY', 180, 76, '/players/salomon-rodriguez.png');

-- --- Player Team Seasons (River Plate 2025 squad) ---
INSERT INTO player_team_seasons (player_id, team_id, season_id, shirt_number, position_code, is_current) VALUES
    ('e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 1, 'GK', true),
    ('e0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 25, 'GK', true),
    ('e0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 30, 'GK', true),
    ('e0000000-0000-0000-0000-000000000017', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 2, 'CB', true),
    ('e0000000-0000-0000-0000-000000000018', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 3, 'CB', true),
    ('e0000000-0000-0000-0000-000000000011', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 4, 'CB', true),
    ('e0000000-0000-0000-0000-000000000022', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 6, 'CB', true),
    ('e0000000-0000-0000-0000-000000000008', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 13, 'LB', true),
    ('e0000000-0000-0000-0000-000000000021', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 15, 'RB', true),
    ('e0000000-0000-0000-0000-000000000020', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 16, 'LB', true),
    ('e0000000-0000-0000-0000-000000000013', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 5, 'DM', true),
    ('e0000000-0000-0000-0000-000000000012', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 8, 'CM', true),
    ('e0000000-0000-0000-0000-000000000023', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 10, 'CM', true),
    ('e0000000-0000-0000-0000-000000000007', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 11, 'AM', true),
    ('e0000000-0000-0000-0000-000000000019', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 14, 'CM', true),
    ('e0000000-0000-0000-0000-000000000015', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 18, 'AM', true),
    ('e0000000-0000-0000-0000-000000000009', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 20, 'CM', true),
    ('e0000000-0000-0000-0000-000000000010', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 22, 'RB', true),
    ('e0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 7, 'RW', true),
    ('e0000000-0000-0000-0000-000000000024', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 9, 'ST', true),
    ('e0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 19, 'ST', true),
    ('e0000000-0000-0000-0000-000000000006', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 21, 'ST', true),
    ('e0000000-0000-0000-0000-000000000014', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 23, 'LW', true),
    ('e0000000-0000-0000-0000-000000000025', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 24, 'RW', true),
    ('e0000000-0000-0000-0000-000000000016', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 26, 'CB', true);
