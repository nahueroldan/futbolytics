-- migrate:up
-- fixtures esta vacia al momento de esta migracion: es seguro exigir phase_id.
-- La identidad del partido pasa a ser (fase, local, visitante), sin fecha.
ALTER TABLE public.fixtures DROP CONSTRAINT uq_fixtures_match;
ALTER TABLE public.fixtures ALTER COLUMN phase_id SET NOT NULL;
ALTER TABLE public.fixtures
    ADD CONSTRAINT uq_fixtures_phase_pair UNIQUE (phase_id, home_team_id, away_team_id);

-- migrate:down
ALTER TABLE public.fixtures DROP CONSTRAINT uq_fixtures_phase_pair;
ALTER TABLE public.fixtures ALTER COLUMN phase_id DROP NOT NULL;
ALTER TABLE public.fixtures
    ADD CONSTRAINT uq_fixtures_match UNIQUE (season_id, home_team_id, away_team_id, match_date);
