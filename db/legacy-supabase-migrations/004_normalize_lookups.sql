-- ============================================================================
-- futbolytics — Normalize lookup tables (004_normalize_lookups)
-- Creates countries, positions, player_team_seasons tables
-- Adds FK constraints to existing country_code / nationality / position columns
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. countries + country_translations
-- ============================================================================

CREATE TABLE IF NOT EXISTS countries (
    code       VARCHAR(2) PRIMARY KEY,
    name       VARCHAR(100) NOT NULL,
    flag_url   VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS country_translations (
    country_code VARCHAR(2)   NOT NULL REFERENCES countries(code) ON DELETE CASCADE,
    locale       VARCHAR(5)   NOT NULL,
    name         VARCHAR(100) NOT NULL,
    PRIMARY KEY (country_code, locale)
);

-- Seed countries that exist in current data (must be before FK constraints)
INSERT INTO countries (code, name, flag_url) VALUES
    ('AM', 'Armenia', '/flags/am.png'),
    ('AR', 'Argentina', '/flags/ar.png'),
    ('BR', 'Brazil', '/flags/br.png'),
    ('CH', 'Switzerland', '/flags/ch.png'),
    ('CL', 'Chile', '/flags/cl.png'),
    ('CO', 'Colombia', '/flags/co.png'),
    ('CR', 'Costa Rica', '/flags/cr.png'),
    ('EC', 'Ecuador', '/flags/ec.png'),
    ('ES', 'Spain', '/flags/es.png'),
    ('HU', 'Hungary', '/flags/hu.png'),
    ('IT', 'Italy', '/flags/it.png'),
    ('JP', 'Japan', '/flags/jp.png'),
    ('MX', 'Mexico', '/flags/mx.png'),
    ('MY', 'Malaysia', '/flags/my.png'),
    ('NG', 'Nigeria', '/flags/ng.png'),
    ('PE', 'Peru', '/flags/pe.png'),
    ('PR', 'Puerto Rico', '/flags/pr.png'),
    ('PY', 'Paraguay', '/flags/py.png'),
    ('SY', 'Syria', '/flags/sy.png'),
    ('US', 'United States', '/flags/us.png'),
    ('UY', 'Uruguay', '/flags/uy.png'),
    ('GB', 'United Kingdom', '/flags/gb.png')
ON CONFLICT (code) DO NOTHING;

INSERT INTO country_translations (country_code, locale, name) VALUES
    ('AM', 'es', 'Armenia'), ('AM', 'en', 'Armenia'), ('AM', 'pt', 'Armênia'),
    ('AR', 'es', 'Argentina'), ('AR', 'en', 'Argentina'), ('AR', 'pt', 'Argentina'),
    ('BR', 'es', 'Brasil'), ('BR', 'en', 'Brazil'), ('BR', 'pt', 'Brasil'),
    ('CH', 'es', 'Suiza'), ('CH', 'en', 'Switzerland'), ('CH', 'pt', 'Suíça'),
    ('CL', 'es', 'Chile'), ('CL', 'en', 'Chile'), ('CL', 'pt', 'Chile'),
    ('CO', 'es', 'Colombia'), ('CO', 'en', 'Colombia'), ('CO', 'pt', 'Colômbia'),
    ('CR', 'es', 'Costa Rica'), ('CR', 'en', 'Costa Rica'), ('CR', 'pt', 'Costa Rica'),
    ('EC', 'es', 'Ecuador'), ('EC', 'en', 'Ecuador'), ('EC', 'pt', 'Equador'),
    ('ES', 'es', 'España'), ('ES', 'en', 'Spain'), ('ES', 'pt', 'Espanha'),
    ('HU', 'es', 'Hungría'), ('HU', 'en', 'Hungary'), ('HU', 'pt', 'Hungria'),
    ('IT', 'es', 'Italia'), ('IT', 'en', 'Italy'), ('IT', 'pt', 'Itália'),
    ('JP', 'es', 'Japón'), ('JP', 'en', 'Japan'), ('JP', 'pt', 'Japão'),
    ('MX', 'es', 'México'), ('MX', 'en', 'Mexico'), ('MX', 'pt', 'México'),
    ('MY', 'es', 'Malasia'), ('MY', 'en', 'Malaysia'), ('MY', 'pt', 'Malásia'),
    ('NG', 'es', 'Nigeria'), ('NG', 'en', 'Nigeria'), ('NG', 'pt', 'Nigéria'),
    ('PE', 'es', 'Perú'), ('PE', 'en', 'Peru'), ('PE', 'pt', 'Peru'),
    ('PR', 'es', 'Puerto Rico'), ('PR', 'en', 'Puerto Rico'), ('PR', 'pt', 'Porto Rico'),
    ('PY', 'es', 'Paraguay'), ('PY', 'en', 'Paraguay'), ('PY', 'pt', 'Paraguai'),
    ('SY', 'es', 'Siria'), ('SY', 'en', 'Syria'), ('SY', 'pt', 'Síria'),
    ('US', 'es', 'Estados Unidos'), ('US', 'en', 'United States'), ('US', 'pt', 'Estados Unidos'),
    ('UY', 'es', 'Uruguay'), ('UY', 'en', 'Uruguay'), ('UY', 'pt', 'Uruguai'),
    ('GB', 'es', 'Reino Unido'), ('GB', 'en', 'United Kingdom'), ('GB', 'pt', 'Reino Unido')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 2. positions + position_translations
-- ============================================================================

CREATE TABLE IF NOT EXISTS positions (
    code        VARCHAR(5) PRIMARY KEY,
    label       VARCHAR(50) NOT NULL,
    description VARCHAR(255),
    sort_order  INT NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS position_translations (
    position_code VARCHAR(5)   NOT NULL REFERENCES positions(code) ON DELETE CASCADE,
    locale        VARCHAR(5)   NOT NULL,
    label         VARCHAR(50)  NOT NULL,
    PRIMARY KEY (position_code, locale)
);

-- Seed standard positions
INSERT INTO positions (code, label, description, sort_order) VALUES
    ('GK',  'Goalkeeper',  'Guardameta',           1),
    ('DEF', 'Defender',    'Defensor',             2),
    ('MID', 'Midfielder',  'Mediocampista',        3),
    ('FWD', 'Forward',     'Delantero',            4)
ON CONFLICT (code) DO NOTHING;

INSERT INTO position_translations (position_code, locale, label) VALUES
    ('GK',  'es', 'Arquero'),
    ('GK',  'en', 'Goalkeeper'),
    ('GK',  'pt', 'Goleiro'),
    ('DEF', 'es', 'Defensor'),
    ('DEF', 'en', 'Defender'),
    ('DEF', 'pt', 'Defensor'),
    ('MID', 'es', 'Mediocampista'),
    ('MID', 'en', 'Midfielder'),
    ('MID', 'pt', 'Meio-campista'),
    ('FWD', 'es', 'Delantero'),
    ('FWD', 'en', 'Forward'),
    ('FWD', 'pt', 'Atacante')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 3. player_team_seasons (join table for transfers per season)
-- ============================================================================

CREATE TABLE IF NOT EXISTS player_team_seasons (
    player_id     UUID         NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    team_id       UUID         NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    season_id     UUID         NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    shirt_number  INT,
    position_code VARCHAR(5)   REFERENCES positions(code),
    joined_date   DATE,
    left_date     DATE,
    is_current    BOOLEAN      DEFAULT false,
    created_at    TIMESTAMPTZ  DEFAULT NOW(),
    PRIMARY KEY (player_id, team_id, season_id)
);

CREATE INDEX IF NOT EXISTS idx_pts_team    ON player_team_seasons(team_id);
CREATE INDEX IF NOT EXISTS idx_pts_season  ON player_team_seasons(season_id);
CREATE INDEX IF NOT EXISTS idx_pts_current ON player_team_seasons(is_current);

-- Backfill current player-team relationships from players table
INSERT INTO player_team_seasons (player_id, team_id, season_id, shirt_number, position_code, is_current)
SELECT
    p.id,
    p.team_id,
    s.id,
    p.shirt_number,
    p.position,
    true
FROM players p
JOIN seasons s ON s.is_current = true
ON CONFLICT (player_id, team_id, season_id) DO NOTHING;

-- ============================================================================
-- 4. Add FK constraints to existing tables
-- ============================================================================

-- 4a. teams.country_code -> countries.code
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_teams_country'
    ) THEN
        ALTER TABLE teams ADD CONSTRAINT fk_teams_country
            FOREIGN KEY (country_code) REFERENCES countries(code);
    END IF;
END $$;

-- 4b. stadiums.country_code -> countries.code
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_stadiums_country'
    ) THEN
        ALTER TABLE stadiums ADD CONSTRAINT fk_stadiums_country
            FOREIGN KEY (country_code) REFERENCES countries(code);
    END IF;
END $$;

-- 4c. leagues.country_code -> countries.code
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_leagues_country'
    ) THEN
        ALTER TABLE leagues ADD CONSTRAINT fk_leagues_country
            FOREIGN KEY (country_code) REFERENCES countries(code);
    END IF;
END $$;

-- 4d. referees.nationality -> countries.code
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_referees_country'
    ) THEN
        ALTER TABLE referees ADD CONSTRAINT fk_referees_country
            FOREIGN KEY (nationality) REFERENCES countries(code);
    END IF;
END $$;

-- 4e. players.position: CHECK -> FK via position_code column
--     Add new FK column, migrate data, drop CHECK + old column, rename
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'players' AND column_name = 'position_code'
    ) THEN
        ALTER TABLE players ADD COLUMN position_code VARCHAR(5) REFERENCES positions(code);
    END IF;
END $$;

UPDATE players SET position_code = position
WHERE position IN ('GK', 'DEF', 'MID', 'FWD') AND position_code IS NULL;

ALTER TABLE players DROP CONSTRAINT IF EXISTS players_position_check;

DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'players' AND column_name = 'position'
          AND column_name != 'position_code'
    ) THEN
        -- Only drop if the old position column still exists (not already renamed)
        PERFORM column_name FROM information_schema.columns
        WHERE table_name = 'players' AND column_name = 'position_code';
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'players' AND column_name = 'position_code'
        ) AND EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'players' AND column_name = 'position'
        ) THEN
            ALTER TABLE players DROP COLUMN position;
            ALTER TABLE players RENAME COLUMN position_code TO position;
        END IF;
    END IF;
END $$;

-- 4f. players.nationality -> countries.code
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_players_nationality'
    ) THEN
        ALTER TABLE players ADD CONSTRAINT fk_players_nationality
            FOREIGN KEY (nationality) REFERENCES countries(code);
    END IF;
END $$;

-- 4g. lineups.position: VARCHAR(5) -> FK via position_code column
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'lineups' AND column_name = 'position_code'
    ) THEN
        ALTER TABLE lineups ADD COLUMN position_code VARCHAR(5) REFERENCES positions(code);
    END IF;
END $$;

UPDATE lineups SET position_code = position
WHERE position IN ('GK', 'DEF', 'MID', 'FWD') AND position_code IS NULL;

DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'lineups' AND column_name = 'position'
    ) AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'lineups' AND column_name = 'position_code'
    ) THEN
        ALTER TABLE lineups DROP COLUMN position;
        ALTER TABLE lineups RENAME COLUMN position_code TO position;
    END IF;
END $$;

ALTER TABLE lineups ALTER COLUMN position SET NOT NULL;

-- ============================================================================
-- 5. updated_at trigger for countries
-- ============================================================================

-- Function already exists from 001_initial.sql; ensure it's present
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.triggers
        WHERE trigger_name = 'update_countries_updated_at'
    ) THEN
        CREATE TRIGGER update_countries_updated_at
            BEFORE UPDATE ON countries
            FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;

-- ============================================================================
-- 6. Indexes for new FK columns
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_players_position ON players (position);
CREATE INDEX IF NOT EXISTS idx_lineups_position ON lineups (position);

COMMIT;

-- ============================================================================
-- DOWN (rollback)
-- ============================================================================
-- To reverse this migration, run:
--
-- BEGIN;
--
-- DROP TRIGGER IF EXISTS update_countries_updated_at ON countries;
--
-- DROP INDEX IF EXISTS idx_players_position;
-- DROP INDEX IF EXISTS idx_lineups_position;
--
-- ALTER TABLE lineups ALTER COLUMN position DROP NOT NULL;
-- ALTER TABLE lineups RENAME COLUMN position TO position_code;
-- ALTER TABLE lineups ADD COLUMN position VARCHAR(5);
-- UPDATE lineups SET position = position_code WHERE position_code IS NOT NULL;
-- ALTER TABLE lineups DROP COLUMN position_code;
--
-- ALTER TABLE players DROP CONSTRAINT IF EXISTS fk_players_nationality;
-- ALTER TABLE players RENAME COLUMN position TO position_code;
-- ALTER TABLE players ADD COLUMN position VARCHAR(3) CHECK (position IN ('GK','DEF','MID','FWD'));
-- UPDATE players SET position = position_code WHERE position_code IS NOT NULL;
-- ALTER TABLE players DROP COLUMN position_code;
--
-- ALTER TABLE referees DROP CONSTRAINT IF EXISTS fk_referees_country;
-- ALTER TABLE leagues   DROP CONSTRAINT IF EXISTS fk_leagues_country;
-- ALTER TABLE stadiums  DROP CONSTRAINT IF EXISTS fk_stadiums_country;
-- ALTER TABLE teams     DROP CONSTRAINT IF EXISTS fk_teams_country;
--
-- DROP TABLE IF EXISTS player_team_seasons CASCADE;
-- DROP TABLE IF EXISTS position_translations CASCADE;
-- DROP TABLE IF EXISTS positions CASCADE;
-- DROP TABLE IF EXISTS country_translations CASCADE;
-- DROP TABLE IF EXISTS countries CASCADE;
--
-- COMMIT;
