-- migrate:up
-- Fase EXPAND de multicompetencia: solo agrega, compatible hacia atras (el
-- deploy anterior sigue sirviendo con este schema). El contract (NOT NULL,
-- quitar UNIQUE(slug)) va en un PR posterior (D10).

-- Ambito de la competencia (pais en minuscula o 'intl'); la unicidad pasa a (scope, slug).
ALTER TABLE public.leagues ADD COLUMN scope character varying(20);
UPDATE public.leagues SET scope = lower(country_code) WHERE scope IS NULL;
ALTER TABLE public.leagues
    ADD CONSTRAINT leagues_scope_format CHECK (scope IS NULL OR scope ~ '^[a-z]{2,12}$');
CREATE UNIQUE INDEX uq_leagues_scope_slug ON public.leagues USING btree (scope, slug);

-- El pipeline y la calidad de datos pasan a ser por liga.
ALTER TABLE public.sync_log ADD COLUMN league_id uuid REFERENCES public.leagues(id);
ALTER TABLE public.data_quality_issues ADD COLUMN league_id uuid REFERENCES public.leagues(id);
UPDATE public.sync_log
SET league_id = (SELECT id FROM public.leagues WHERE slug = 'liga-profesional')
WHERE league_id IS NULL;
UPDATE public.data_quality_issues
SET league_id = (SELECT id FROM public.leagues WHERE slug = 'liga-profesional')
WHERE league_id IS NULL;
CREATE INDEX idx_sync_log_league_started ON public.sync_log USING btree (league_id, started_at DESC);

-- Participantes de cada temporada (copas con equipos sin fixtures todavia).
CREATE TABLE public.season_teams (
    season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
    team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    PRIMARY KEY (season_id, team_id)
);
CREATE INDEX idx_season_teams_team ON public.season_teams USING btree (team_id);
INSERT INTO public.season_teams (season_id, team_id)
SELECT DISTINCT f.season_id, t.team_id
FROM public.fixtures f
CROSS JOIN LATERAL (VALUES (f.home_team_id), (f.away_team_id)) AS t(team_id)
ON CONFLICT DO NOTHING;

-- Torneo y ida/vuelta por fase.
ALTER TABLE public.season_phases
    ADD COLUMN tournament character varying(50),
    ADD COLUMN legs smallint,
    ADD CONSTRAINT season_phases_legs_check CHECK (legs IS NULL OR legs IN (1, 2));
UPDATE public.season_phases
SET tournament = regexp_replace(slug, '-playoffs$', '')
WHERE tournament IS NULL;
UPDATE public.season_phases SET legs = 1 WHERE legs IS NULL;

-- Penales y cruces de ida y vuelta en los partidos.
ALTER TABLE public.fixtures
    ADD COLUMN home_penalties smallint,
    ADD COLUMN away_penalties smallint,
    ADD COLUMN leg smallint,
    ADD COLUMN tie_key text,
    ADD CONSTRAINT fixtures_penalties_check CHECK (
        (home_penalties IS NULL AND away_penalties IS NULL)
        OR (home_penalties IS NOT NULL AND away_penalties IS NOT NULL AND home_penalties >= 0 AND away_penalties >= 0)
    ),
    ADD CONSTRAINT fixtures_leg_check CHECK (leg IS NULL OR leg IN (1, 2));
CREATE INDEX idx_fixtures_tie ON public.fixtures USING btree (phase_id, tie_key) WHERE tie_key IS NOT NULL;

-- migrate:down
DROP INDEX public.idx_fixtures_tie;
ALTER TABLE public.fixtures
    DROP CONSTRAINT fixtures_leg_check,
    DROP CONSTRAINT fixtures_penalties_check,
    DROP COLUMN tie_key,
    DROP COLUMN leg,
    DROP COLUMN away_penalties,
    DROP COLUMN home_penalties;

ALTER TABLE public.season_phases
    DROP CONSTRAINT season_phases_legs_check,
    DROP COLUMN legs,
    DROP COLUMN tournament;

DROP TABLE public.season_teams;

DROP INDEX public.idx_sync_log_league_started;
ALTER TABLE public.data_quality_issues DROP COLUMN league_id;
ALTER TABLE public.sync_log DROP COLUMN league_id;

DROP INDEX public.uq_leagues_scope_slug;
ALTER TABLE public.leagues DROP CONSTRAINT leagues_scope_format;
ALTER TABLE public.leagues DROP COLUMN scope;
