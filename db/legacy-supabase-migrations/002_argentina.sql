-- ============================================================================
-- futbolytics — Argentina schema migration (002_argentina)
-- Generated from nested directory structure
-- ============================================================================

-- Source: supabase/migrations/002_argentina/01_schema/01_stadiums.sql

-- ============================================================================
-- 002_argentina — 01_schema — stadiums
-- ============================================================================

CREATE TABLE IF NOT EXISTS stadiums (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(150) NOT NULL,
    city        VARCHAR(100) NOT NULL,
    capacity    INT NOT NULL CHECK (capacity > 0),
    country_code VARCHAR(2) NOT NULL DEFAULT 'AR',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- Source: supabase/migrations/002_argentina/01_schema/02_referees.sql

-- ============================================================================
-- 002_argentina — 01_schema — referees
-- ============================================================================

CREATE TABLE IF NOT EXISTS referees (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(150) NOT NULL,
    nationality VARCHAR(2) NOT NULL DEFAULT 'AR',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- Source: supabase/migrations/002_argentina/01_schema/03_players.sql

-- ============================================================================
-- 002_argentina — 01_schema — players
-- ============================================================================

CREATE TABLE IF NOT EXISTS players (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug          VARCHAR(150) NOT NULL UNIQUE,
    team_id       UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    name          VARCHAR(150) NOT NULL,
    shirt_number  INT CHECK (shirt_number BETWEEN 1 AND 99),
    position      VARCHAR(3) NOT NULL CHECK (position IN ('GK','DEF','MID','FWD')),
    date_of_birth DATE,
    nationality   VARCHAR(2) NOT NULL DEFAULT 'AR',
    photo_url     VARCHAR(255),
    height_cm     INT CHECK (height_cm BETWEEN 150 AND 210),
    weight_kg     INT CHECK (weight_kg BETWEEN 50 AND 110),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- Source: supabase/migrations/002_argentina/01_schema/04_player_translations.sql

-- ============================================================================
-- 002_argentina — 01_schema — player_translations
-- ============================================================================

CREATE TABLE IF NOT EXISTS player_translations (
    player_id UUID         NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    locale    VARCHAR(5)   NOT NULL,
    name      VARCHAR(150) NOT NULL,
    PRIMARY KEY (player_id, locale)
);


-- Source: supabase/migrations/002_argentina/01_schema/05_match_events.sql

-- ============================================================================
-- 002_argentina — 01_schema — match_events
-- ============================================================================

CREATE TABLE IF NOT EXISTS match_events (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fixture_id       UUID NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
    team_id          UUID NOT NULL REFERENCES teams(id),
    player_id        UUID REFERENCES players(id),
    type             VARCHAR(30) NOT NULL CHECK (type IN ('goal','own_goal','yellow_card','red_card','second_yellow','substitution_in','substitution_out','var_penalty','penalty_missed')),
    minute           INT NOT NULL CHECK (minute >= 0),
    minute_extra     INT CHECK (minute_extra >= 0),
    assist_player_id UUID REFERENCES players(id),
    detail           TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- Source: supabase/migrations/002_argentina/01_schema/06_lineups.sql

-- ============================================================================
-- 002_argentina — 01_schema — lineups
-- ============================================================================

CREATE TABLE IF NOT EXISTS lineups (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fixture_id   UUID NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
    team_id      UUID NOT NULL REFERENCES teams(id),
    player_id    UUID NOT NULL REFERENCES players(id),
    is_starter   BOOLEAN NOT NULL DEFAULT false,
    position     VARCHAR(5),
    shirt_number INT,
    captain      BOOLEAN NOT NULL DEFAULT false,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- Source: supabase/migrations/002_argentina/01_schema/07_team_season_stats.sql

-- ============================================================================
-- 002_argentina — 01_schema — team_season_stats
-- ============================================================================

CREATE TABLE IF NOT EXISTS team_season_stats (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id         UUID NOT NULL REFERENCES teams(id),
    season_id       UUID NOT NULL REFERENCES seasons(id),
    points          INT NOT NULL DEFAULT 0,
    played          INT NOT NULL DEFAULT 0,
    won             INT NOT NULL DEFAULT 0,
    drawn           INT NOT NULL DEFAULT 0,
    lost            INT NOT NULL DEFAULT 0,
    goals_for       INT NOT NULL DEFAULT 0,
    goals_against   INT NOT NULL DEFAULT 0,
    goal_difference INT GENERATED ALWAYS AS (goals_for - goals_against) STORED,
    form            JSONB DEFAULT '[]',
    home_played     INT NOT NULL DEFAULT 0,
    home_won        INT NOT NULL DEFAULT 0,
    home_drawn      INT NOT NULL DEFAULT 0,
    home_lost       INT NOT NULL DEFAULT 0,
    home_gf         INT NOT NULL DEFAULT 0,
    home_ga         INT NOT NULL DEFAULT 0,
    away_played     INT NOT NULL DEFAULT 0,
    away_won        INT NOT NULL DEFAULT 0,
    away_drawn      INT NOT NULL DEFAULT 0,
    away_lost       INT NOT NULL DEFAULT 0,
    away_gf         INT NOT NULL DEFAULT 0,
    away_ga         INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (team_id, season_id)
);


-- Source: supabase/migrations/002_argentina/01_schema/08_player_season_stats.sql

-- ============================================================================
-- 002_argentina — 01_schema — player_season_stats
-- ============================================================================

CREATE TABLE IF NOT EXISTS player_season_stats (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    player_id             UUID NOT NULL REFERENCES players(id),
    season_id             UUID NOT NULL REFERENCES seasons(id),
    goals                 INT NOT NULL DEFAULT 0,
    assists               INT NOT NULL DEFAULT 0,
    yellow_cards          INT NOT NULL DEFAULT 0,
    red_cards             INT NOT NULL DEFAULT 0,
    minutes_played        INT NOT NULL DEFAULT 0,
    matches_started       INT NOT NULL DEFAULT 0,
    matches_substituted_in  INT NOT NULL DEFAULT 0,
    matches_substituted_out INT NOT NULL DEFAULT 0,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (player_id, season_id)
);


-- Source: supabase/migrations/002_argentina/01_schema/09_tv_channels.sql

-- ============================================================================
-- 002_argentina — 01_schema — tv_channels
-- ============================================================================

CREATE TABLE IF NOT EXISTS tv_channels (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(100) NOT NULL,
    country_code VARCHAR(2) NOT NULL DEFAULT 'AR',
    logo_url    VARCHAR(255),
    streaming   BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- Source: supabase/migrations/002_argentina/01_schema/10_fixture_tv.sql

-- ============================================================================
-- 002_argentina — 01_schema — fixture_tv
-- ============================================================================

CREATE TABLE IF NOT EXISTS fixture_tv (
    fixture_id    UUID NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
    tv_channel_id UUID NOT NULL REFERENCES tv_channels(id) ON DELETE CASCADE,
    PRIMARY KEY (fixture_id, tv_channel_id)
);


-- Source: supabase/migrations/002_argentina/01_schema/11_alter_fixtures.sql

-- ============================================================================
-- 002_argentina — 01_schema — alter fixtures
-- ============================================================================

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'fixtures' AND column_name = 'stadium_id') THEN
        ALTER TABLE fixtures ADD COLUMN stadium_id UUID REFERENCES stadiums(id);
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'fixtures' AND column_name = 'referee_id') THEN
        ALTER TABLE fixtures ADD COLUMN referee_id UUID REFERENCES referees(id);
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'fixtures' AND column_name = 'minute') THEN
        ALTER TABLE fixtures ADD COLUMN minute INT CHECK (minute >= 0);
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'fixtures' AND column_name = 'attendance') THEN
        ALTER TABLE fixtures ADD COLUMN attendance INT CHECK (attendance >= 0);
    END IF;
END $$;


-- Source: supabase/migrations/002_argentina/02_indexes/01_indexes.sql

-- ============================================================================
-- 002_argentina — 02_indexes
-- ============================================================================

-- stadiums
CREATE INDEX IF NOT EXISTS idx_stadiums_city ON stadiums (city);
CREATE INDEX IF NOT EXISTS idx_stadiums_country ON stadiums (country_code);

-- referees
CREATE INDEX IF NOT EXISTS idx_referees_nationality ON referees (nationality);

-- players
CREATE INDEX IF NOT EXISTS idx_players_team ON players (team_id);
CREATE INDEX IF NOT EXISTS idx_players_slug ON players (slug);
CREATE INDEX IF NOT EXISTS idx_players_position ON players (position);
CREATE INDEX IF NOT EXISTS idx_players_nationality ON players (nationality);

-- match_events
CREATE INDEX IF NOT EXISTS idx_match_events_fixture ON match_events (fixture_id);
CREATE INDEX IF NOT EXISTS idx_match_events_player ON match_events (player_id);
CREATE INDEX IF NOT EXISTS idx_match_events_team ON match_events (team_id);
CREATE INDEX IF NOT EXISTS idx_match_events_type ON match_events (type);
CREATE INDEX IF NOT EXISTS idx_match_events_minute ON match_events (minute);

-- lineups
CREATE INDEX IF NOT EXISTS idx_lineups_fixture ON lineups (fixture_id);
CREATE INDEX IF NOT EXISTS idx_lineups_team ON lineups (team_id);
CREATE INDEX IF NOT EXISTS idx_lineups_player ON lineups (player_id);

-- team_season_stats
CREATE INDEX IF NOT EXISTS idx_team_season_stats_season ON team_season_stats (season_id);
CREATE INDEX IF NOT EXISTS idx_team_season_stats_team ON team_season_stats (team_id);

-- player_season_stats
CREATE INDEX IF NOT EXISTS idx_player_season_stats_season ON player_season_stats (season_id);
CREATE INDEX IF NOT EXISTS idx_player_season_stats_player ON player_season_stats (player_id);

-- tv_channels
CREATE INDEX IF NOT EXISTS idx_tv_channels_country ON tv_channels (country_code);

-- fixture_tv
CREATE INDEX IF NOT EXISTS idx_fixture_tv_fixture ON fixture_tv (fixture_id);
CREATE INDEX IF NOT EXISTS idx_fixture_tv_channel ON fixture_tv (tv_channel_id);

-- fixtures (new columns)
CREATE INDEX IF NOT EXISTS idx_fixtures_stadium ON fixtures (stadium_id);
CREATE INDEX IF NOT EXISTS idx_fixtures_referee ON fixtures (referee_id);
CREATE INDEX IF NOT EXISTS idx_fixtures_minute ON fixtures (minute) WHERE minute IS NOT NULL;


-- Source: supabase/migrations/002_argentina/03_triggers/01_triggers.sql

-- ============================================================================
-- 002_argentina — 03_triggers
-- ============================================================================

CREATE TRIGGER trg_players_updated_at
    BEFORE UPDATE ON players
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_team_season_stats_updated_at
    BEFORE UPDATE ON team_season_stats
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_player_season_stats_updated_at
    BEFORE UPDATE ON player_season_stats
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();


