-- migrate:up
-- Baseline del schema (sustituye a supabase/migrations 001-012, ahora en db/legacy-supabase-migrations/).

--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

--
-- Name: countries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.countries (
    code character varying(2) NOT NULL,
    name character varying(100) NOT NULL,
    flag_url character varying(255),
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

--
-- Name: country_translations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.country_translations (
    country_code character varying(2) NOT NULL,
    locale character varying(5) NOT NULL,
    name character varying(100) NOT NULL
);

--
-- Name: fixtures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fixtures (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    season_id uuid NOT NULL,
    home_team_id uuid NOT NULL,
    away_team_id uuid NOT NULL,
    match_date timestamp with time zone NOT NULL,
    round integer NOT NULL,
    stadium_id uuid,
    status character varying(20) DEFAULT 'scheduled'::character varying NOT NULL,
    home_score integer,
    away_score integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    referee_id uuid,
    minute integer,
    attendance integer,
    CONSTRAINT fixtures_attendance_check CHECK ((attendance >= 0)),
    CONSTRAINT fixtures_different_teams CHECK ((home_team_id <> away_team_id)),
    CONSTRAINT fixtures_minute_check CHECK ((minute >= 0)),
    CONSTRAINT fixtures_status_check CHECK (((status)::text = ANY ((ARRAY['scheduled'::character varying, 'live'::character varying, 'finished'::character varying, 'postponed'::character varying, 'cancelled'::character varying])::text[])))
);

--
-- Name: league_translations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.league_translations (
    league_id uuid NOT NULL,
    locale character varying(5) NOT NULL,
    name character varying(100) NOT NULL,
    description text
);

--
-- Name: leagues; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.leagues (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug character varying(100) NOT NULL,
    country_code character varying(2) NOT NULL,
    tier integer NOT NULL,
    type character varying(20) NOT NULL,
    logo_url character varying(255),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT leagues_tier_check CHECK ((tier >= 1)),
    CONSTRAINT leagues_type_check CHECK (((type)::text = ANY ((ARRAY['league'::character varying, 'cup'::character varying])::text[])))
);

--
-- Name: match_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.match_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    fixture_id uuid NOT NULL,
    team_id uuid NOT NULL,
    player_id uuid,
    type character varying(30) NOT NULL,
    minute integer NOT NULL,
    minute_extra integer,
    assist_player_id uuid,
    detail text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT match_events_minute_check CHECK ((minute >= 0)),
    CONSTRAINT match_events_minute_extra_check CHECK ((minute_extra >= 0)),
    CONSTRAINT match_events_type_check CHECK (((type)::text = ANY ((ARRAY['goal'::character varying, 'own_goal'::character varying, 'yellow_card'::character varying, 'red_card'::character varying, 'second_yellow'::character varying, 'substitution_in'::character varying, 'substitution_out'::character varying, 'var_penalty'::character varying, 'penalty_missed'::character varying])::text[])))
);

--
-- Name: player_stats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.player_stats (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    player_id uuid NOT NULL,
    season_id uuid NOT NULL,
    stat_type character varying(30) NOT NULL,
    value integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT player_stats_stat_type_check CHECK (((stat_type)::text = ANY ((ARRAY['goals'::character varying, 'assists'::character varying, 'yellow_cards'::character varying, 'red_cards'::character varying, 'tackles'::character varying])::text[])))
);

--
-- Name: TABLE player_stats; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.player_stats IS 'Player statistics per season (goals, assists, cards, tackles)';

--
-- Name: player_team_seasons; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.player_team_seasons (
    player_id uuid NOT NULL,
    team_id uuid NOT NULL,
    season_id uuid NOT NULL,
    shirt_number integer,
    position_code character varying(5),
    joined_date date,
    left_date date,
    is_current boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now()
);

--
-- Name: players; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.players (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug character varying(150) NOT NULL,
    team_id uuid NOT NULL,
    name character varying(150) NOT NULL,
    shirt_number integer,
    date_of_birth date,
    nationality character varying(2) DEFAULT 'AR'::character varying NOT NULL,
    photo_url character varying(255),
    height_cm integer,
    weight_kg integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    "position" character varying(5),
    CONSTRAINT players_height_cm_check CHECK (((height_cm >= 150) AND (height_cm <= 210))),
    CONSTRAINT players_shirt_number_check CHECK (((shirt_number >= 1) AND (shirt_number <= 99))),
    CONSTRAINT players_weight_kg_check CHECK (((weight_kg >= 50) AND (weight_kg <= 110)))
);

--
-- Name: position_translations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.position_translations (
    position_code character varying(5) NOT NULL,
    locale character varying(5) NOT NULL,
    label character varying(50) NOT NULL
);

--
-- Name: positions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.positions (
    code character varying(5) NOT NULL,
    label character varying(50) NOT NULL,
    description character varying(255),
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

--
-- Name: referees; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.referees (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(150) NOT NULL,
    nationality character varying(2) DEFAULT 'AR'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: seasons; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.seasons (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    league_id uuid NOT NULL,
    name character varying(50) NOT NULL,
    year_start integer NOT NULL,
    year_end integer NOT NULL,
    is_current boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT seasons_year_range CHECK ((year_start <= year_end))
);

--
-- Name: source_mappings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.source_mappings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source character varying(50) NOT NULL,
    entity_type character varying(20) NOT NULL,
    external_id character varying(100) NOT NULL,
    internal_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: TABLE source_mappings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.source_mappings IS 'Maps external IDs (Promiedos team codes, etc.) to our internal UUIDs';

--
-- Name: COLUMN source_mappings.source; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.source_mappings.source IS 'promiedos';

--
-- Name: COLUMN source_mappings.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.source_mappings.entity_type IS 'team, fixture, player';

--
-- Name: COLUMN source_mappings.external_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.source_mappings.external_id IS 'External identifier (e.g. igi for River in Promiedos)';

--
-- Name: stadiums; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stadiums (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(150) NOT NULL,
    city character varying(100) NOT NULL,
    capacity integer NOT NULL,
    country_code character varying(2) DEFAULT 'AR'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT stadiums_capacity_check CHECK ((capacity > 0))
);

--
-- Name: sync_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sync_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source character varying(50) NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    rows_inserted integer DEFAULT 0,
    rows_updated integer DEFAULT 0,
    status character varying(20) DEFAULT 'running'::character varying NOT NULL,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: TABLE sync_log; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.sync_log IS 'Tracks each data sync run: source, timing, row counts, status';

--
-- Name: COLUMN sync_log.source; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.sync_log.source IS 'Adapter name: promiedos-hc, promiedos-gea, etc.';

--
-- Name: COLUMN sync_log.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.sync_log.status IS 'running, success, error, timeout';

--
-- Name: team_season_stats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.team_season_stats (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    team_id uuid NOT NULL,
    season_id uuid NOT NULL,
    points integer DEFAULT 0 NOT NULL,
    played integer DEFAULT 0 NOT NULL,
    won integer DEFAULT 0 NOT NULL,
    drawn integer DEFAULT 0 NOT NULL,
    lost integer DEFAULT 0 NOT NULL,
    goals_for integer DEFAULT 0 NOT NULL,
    goals_against integer DEFAULT 0 NOT NULL,
    goal_difference integer GENERATED ALWAYS AS ((goals_for - goals_against)) STORED,
    form jsonb DEFAULT '[]'::jsonb,
    home_played integer DEFAULT 0 NOT NULL,
    home_won integer DEFAULT 0 NOT NULL,
    home_drawn integer DEFAULT 0 NOT NULL,
    home_lost integer DEFAULT 0 NOT NULL,
    home_gf integer DEFAULT 0 NOT NULL,
    home_ga integer DEFAULT 0 NOT NULL,
    away_played integer DEFAULT 0 NOT NULL,
    away_won integer DEFAULT 0 NOT NULL,
    away_drawn integer DEFAULT 0 NOT NULL,
    away_lost integer DEFAULT 0 NOT NULL,
    away_gf integer DEFAULT 0 NOT NULL,
    away_ga integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    group_name character varying(10) DEFAULT 'unknown'::character varying NOT NULL
);

--
-- Name: COLUMN team_season_stats.group_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team_season_stats.group_name IS 'Group/zone identifier (A, B, acumulado)';

--
-- Name: teams; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.teams (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug character varying(100) NOT NULL,
    short_code character varying(10) NOT NULL,
    country_code character varying(2) NOT NULL,
    founded_year integer,
    stadium_name character varying(100),
    stadium_capacity integer,
    logo_url character varying(255),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    name character varying(100)
);

--
-- Name: tv_channels; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tv_channels (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100) NOT NULL,
    country_code character varying(2) DEFAULT 'AR'::character varying NOT NULL,
    logo_url character varying(255),
    streaming boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: countries countries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.countries
    ADD CONSTRAINT countries_pkey PRIMARY KEY (code);

--
-- Name: country_translations country_translations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.country_translations
    ADD CONSTRAINT country_translations_pkey PRIMARY KEY (country_code, locale);

--
-- Name: fixtures fixtures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixtures
    ADD CONSTRAINT fixtures_pkey PRIMARY KEY (id);

--
-- Name: league_translations league_translations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.league_translations
    ADD CONSTRAINT league_translations_pkey PRIMARY KEY (league_id, locale);

--
-- Name: leagues leagues_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leagues
    ADD CONSTRAINT leagues_pkey PRIMARY KEY (id);

--
-- Name: leagues leagues_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leagues
    ADD CONSTRAINT leagues_slug_key UNIQUE (slug);

--
-- Name: match_events match_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.match_events
    ADD CONSTRAINT match_events_pkey PRIMARY KEY (id);

--
-- Name: player_stats player_stats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_stats
    ADD CONSTRAINT player_stats_pkey PRIMARY KEY (id);

--
-- Name: player_stats player_stats_player_id_season_id_stat_type_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_stats
    ADD CONSTRAINT player_stats_player_id_season_id_stat_type_key UNIQUE (player_id, season_id, stat_type);

--
-- Name: player_team_seasons player_team_seasons_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_team_seasons
    ADD CONSTRAINT player_team_seasons_pkey PRIMARY KEY (player_id, team_id, season_id);

--
-- Name: players players_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_pkey PRIMARY KEY (id);

--
-- Name: players players_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_slug_key UNIQUE (slug);

--
-- Name: position_translations position_translations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.position_translations
    ADD CONSTRAINT position_translations_pkey PRIMARY KEY (position_code, locale);

--
-- Name: positions positions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.positions
    ADD CONSTRAINT positions_pkey PRIMARY KEY (code);

--
-- Name: referees referees_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.referees
    ADD CONSTRAINT referees_pkey PRIMARY KEY (id);

--
-- Name: seasons seasons_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seasons
    ADD CONSTRAINT seasons_pkey PRIMARY KEY (id);

--
-- Name: source_mappings source_mappings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.source_mappings
    ADD CONSTRAINT source_mappings_pkey PRIMARY KEY (id);

--
-- Name: source_mappings source_mappings_source_entity_type_external_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.source_mappings
    ADD CONSTRAINT source_mappings_source_entity_type_external_id_key UNIQUE (source, entity_type, external_id);

--
-- Name: stadiums stadiums_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stadiums
    ADD CONSTRAINT stadiums_pkey PRIMARY KEY (id);

--
-- Name: sync_log sync_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sync_log
    ADD CONSTRAINT sync_log_pkey PRIMARY KEY (id);

--
-- Name: team_season_stats team_season_stats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team_season_stats
    ADD CONSTRAINT team_season_stats_pkey PRIMARY KEY (id);

--
-- Name: team_season_stats team_season_stats_team_season_group_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team_season_stats
    ADD CONSTRAINT team_season_stats_team_season_group_key UNIQUE (team_id, season_id, group_name);

--
-- Name: teams teams_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teams
    ADD CONSTRAINT teams_pkey PRIMARY KEY (id);

--
-- Name: teams teams_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teams
    ADD CONSTRAINT teams_slug_key UNIQUE (slug);

--
-- Name: tv_channels tv_channels_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tv_channels
    ADD CONSTRAINT tv_channels_pkey PRIMARY KEY (id);

--
-- Name: fixtures uq_fixtures_match; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixtures
    ADD CONSTRAINT uq_fixtures_match UNIQUE (season_id, home_team_id, away_team_id, match_date);

--
-- Name: idx_fixtures_away_team; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fixtures_away_team ON public.fixtures USING btree (away_team_id);

--
-- Name: idx_fixtures_home_team; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fixtures_home_team ON public.fixtures USING btree (home_team_id);

--
-- Name: idx_fixtures_minute; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fixtures_minute ON public.fixtures USING btree (minute) WHERE (minute IS NOT NULL);

--
-- Name: idx_fixtures_referee; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fixtures_referee ON public.fixtures USING btree (referee_id);

--
-- Name: idx_fixtures_season_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fixtures_season_date ON public.fixtures USING btree (season_id, match_date);

--
-- Name: idx_fixtures_stadium; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fixtures_stadium ON public.fixtures USING btree (stadium_id);

--
-- Name: idx_fixtures_status_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fixtures_status_date ON public.fixtures USING btree (status, match_date);

--
-- Name: idx_league_translations_locale; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_league_translations_locale ON public.league_translations USING btree (locale);

--
-- Name: idx_leagues_country_tier; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leagues_country_tier ON public.leagues USING btree (country_code, tier);

--
-- Name: idx_leagues_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leagues_slug ON public.leagues USING btree (slug);

--
-- Name: idx_match_events_fixture; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_match_events_fixture ON public.match_events USING btree (fixture_id);

--
-- Name: idx_match_events_minute; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_match_events_minute ON public.match_events USING btree (minute);

--
-- Name: idx_match_events_player; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_match_events_player ON public.match_events USING btree (player_id);

--
-- Name: idx_match_events_team; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_match_events_team ON public.match_events USING btree (team_id);

--
-- Name: idx_match_events_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_match_events_type ON public.match_events USING btree (type);

--
-- Name: idx_player_stats_player; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_player_stats_player ON public.player_stats USING btree (player_id);

--
-- Name: idx_player_stats_season_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_player_stats_season_type ON public.player_stats USING btree (season_id, stat_type, value DESC);

--
-- Name: idx_players_nationality; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_players_nationality ON public.players USING btree (nationality);

--
-- Name: idx_players_position; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_players_position ON public.players USING btree ("position");

--
-- Name: idx_players_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_players_slug ON public.players USING btree (slug);

--
-- Name: idx_players_team; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_players_team ON public.players USING btree (team_id);

--
-- Name: idx_players_team_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_players_team_slug ON public.players USING btree (team_id, slug);

--
-- Name: idx_pts_current; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pts_current ON public.player_team_seasons USING btree (is_current);

--
-- Name: idx_pts_season; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pts_season ON public.player_team_seasons USING btree (season_id);

--
-- Name: idx_pts_team; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pts_team ON public.player_team_seasons USING btree (team_id);

--
-- Name: idx_referees_nationality; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_referees_nationality ON public.referees USING btree (nationality);

--
-- Name: idx_seasons_current; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_seasons_current ON public.seasons USING btree (is_current) WHERE (is_current = true);

--
-- Name: idx_seasons_league; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_seasons_league ON public.seasons USING btree (league_id);

--
-- Name: idx_source_mappings_internal; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_source_mappings_internal ON public.source_mappings USING btree (internal_id);

--
-- Name: idx_source_mappings_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_source_mappings_source ON public.source_mappings USING btree (source, entity_type);

--
-- Name: idx_stadiums_city; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stadiums_city ON public.stadiums USING btree (city);

--
-- Name: idx_stadiums_country; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stadiums_country ON public.stadiums USING btree (country_code);

--
-- Name: idx_sync_log_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sync_log_source ON public.sync_log USING btree (source);

--
-- Name: idx_sync_log_started; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sync_log_started ON public.sync_log USING btree (started_at DESC);

--
-- Name: idx_team_season_stats_group; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_season_stats_group ON public.team_season_stats USING btree (group_name);

--
-- Name: idx_team_season_stats_season; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_season_stats_season ON public.team_season_stats USING btree (season_id);

--
-- Name: idx_team_season_stats_team; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_season_stats_team ON public.team_season_stats USING btree (team_id);

--
-- Name: idx_teams_country_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_teams_country_code ON public.teams USING btree (country_code);

--
-- Name: idx_teams_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_teams_slug ON public.teams USING btree (slug);

--
-- Name: idx_tv_channels_country; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tv_channels_country ON public.tv_channels USING btree (country_code);

--
-- Name: fixtures trg_fixtures_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_fixtures_updated_at BEFORE UPDATE ON public.fixtures FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

--
-- Name: leagues trg_leagues_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_leagues_updated_at BEFORE UPDATE ON public.leagues FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

--
-- Name: player_stats trg_player_stats_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_player_stats_updated_at BEFORE UPDATE ON public.player_stats FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

--
-- Name: players trg_players_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_players_updated_at BEFORE UPDATE ON public.players FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

--
-- Name: team_season_stats trg_team_season_stats_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_team_season_stats_updated_at BEFORE UPDATE ON public.team_season_stats FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

--
-- Name: teams trg_teams_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_teams_updated_at BEFORE UPDATE ON public.teams FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

--
-- Name: countries update_countries_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_countries_updated_at BEFORE UPDATE ON public.countries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

--
-- Name: country_translations country_translations_country_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.country_translations
    ADD CONSTRAINT country_translations_country_code_fkey FOREIGN KEY (country_code) REFERENCES public.countries(code) ON DELETE CASCADE;

--
-- Name: fixtures fixtures_away_team_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixtures
    ADD CONSTRAINT fixtures_away_team_id_fkey FOREIGN KEY (away_team_id) REFERENCES public.teams(id);

--
-- Name: fixtures fixtures_home_team_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixtures
    ADD CONSTRAINT fixtures_home_team_id_fkey FOREIGN KEY (home_team_id) REFERENCES public.teams(id);

--
-- Name: fixtures fixtures_referee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixtures
    ADD CONSTRAINT fixtures_referee_id_fkey FOREIGN KEY (referee_id) REFERENCES public.referees(id);

--
-- Name: fixtures fixtures_season_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fixtures
    ADD CONSTRAINT fixtures_season_id_fkey FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE CASCADE;

--
-- Name: leagues fk_leagues_country; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leagues
    ADD CONSTRAINT fk_leagues_country FOREIGN KEY (country_code) REFERENCES public.countries(code);

--
-- Name: players fk_players_nationality; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT fk_players_nationality FOREIGN KEY (nationality) REFERENCES public.countries(code);

--
-- Name: referees fk_referees_country; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.referees
    ADD CONSTRAINT fk_referees_country FOREIGN KEY (nationality) REFERENCES public.countries(code);

--
-- Name: stadiums fk_stadiums_country; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stadiums
    ADD CONSTRAINT fk_stadiums_country FOREIGN KEY (country_code) REFERENCES public.countries(code);

--
-- Name: teams fk_teams_country; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teams
    ADD CONSTRAINT fk_teams_country FOREIGN KEY (country_code) REFERENCES public.countries(code);

--
-- Name: league_translations league_translations_league_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.league_translations
    ADD CONSTRAINT league_translations_league_id_fkey FOREIGN KEY (league_id) REFERENCES public.leagues(id) ON DELETE CASCADE;

--
-- Name: match_events match_events_assist_player_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.match_events
    ADD CONSTRAINT match_events_assist_player_id_fkey FOREIGN KEY (assist_player_id) REFERENCES public.players(id);

--
-- Name: match_events match_events_fixture_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.match_events
    ADD CONSTRAINT match_events_fixture_id_fkey FOREIGN KEY (fixture_id) REFERENCES public.fixtures(id) ON DELETE CASCADE;

--
-- Name: match_events match_events_player_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.match_events
    ADD CONSTRAINT match_events_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id);

--
-- Name: match_events match_events_team_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.match_events
    ADD CONSTRAINT match_events_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id);

--
-- Name: player_stats player_stats_player_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_stats
    ADD CONSTRAINT player_stats_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE;

--
-- Name: player_stats player_stats_season_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_stats
    ADD CONSTRAINT player_stats_season_id_fkey FOREIGN KEY (season_id) REFERENCES public.seasons(id);

--
-- Name: player_team_seasons player_team_seasons_player_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_team_seasons
    ADD CONSTRAINT player_team_seasons_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE;

--
-- Name: player_team_seasons player_team_seasons_position_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_team_seasons
    ADD CONSTRAINT player_team_seasons_position_code_fkey FOREIGN KEY (position_code) REFERENCES public.positions(code);

--
-- Name: player_team_seasons player_team_seasons_season_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_team_seasons
    ADD CONSTRAINT player_team_seasons_season_id_fkey FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE CASCADE;

--
-- Name: player_team_seasons player_team_seasons_team_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.player_team_seasons
    ADD CONSTRAINT player_team_seasons_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id) ON DELETE CASCADE;

--
-- Name: players players_position_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_position_code_fkey FOREIGN KEY ("position") REFERENCES public.positions(code);

--
-- Name: players players_team_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.players
    ADD CONSTRAINT players_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id) ON DELETE CASCADE;

--
-- Name: position_translations position_translations_position_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.position_translations
    ADD CONSTRAINT position_translations_position_code_fkey FOREIGN KEY (position_code) REFERENCES public.positions(code) ON DELETE CASCADE;

--
-- Name: seasons seasons_league_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seasons
    ADD CONSTRAINT seasons_league_id_fkey FOREIGN KEY (league_id) REFERENCES public.leagues(id) ON DELETE CASCADE;

--
-- Name: team_season_stats team_season_stats_season_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team_season_stats
    ADD CONSTRAINT team_season_stats_season_id_fkey FOREIGN KEY (season_id) REFERENCES public.seasons(id);

--
-- Name: team_season_stats team_season_stats_team_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team_season_stats
    ADD CONSTRAINT team_season_stats_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id);

--
-- PostgreSQL database dump complete
--


-- migrate:down
-- Baseline sin rollback: no hay un estado anterior al que volver.
