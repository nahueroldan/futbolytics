-- migrate:up
CREATE TABLE public.season_phases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    season_id uuid NOT NULL,
    slug character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    kind character varying(20) NOT NULL,
    counts_for_annual boolean DEFAULT false NOT NULL,
    counts_for_relegation boolean DEFAULT false NOT NULL,
    starts_on date,
    ends_on date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT season_phases_pkey PRIMARY KEY (id),
    CONSTRAINT season_phases_season_id_fkey FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE CASCADE,
    CONSTRAINT season_phases_kind_check CHECK (kind IN ('regular', 'playoff', 'desempate')),
    CONSTRAINT season_phases_dates_check CHECK (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on),
    CONSTRAINT uq_season_phases_season_slug UNIQUE (season_id, slug)
);

ALTER TABLE public.fixtures ADD COLUMN phase_id uuid;
ALTER TABLE public.fixtures
    ADD CONSTRAINT fixtures_phase_id_fkey FOREIGN KEY (phase_id) REFERENCES public.season_phases(id);
CREATE INDEX idx_fixtures_phase ON public.fixtures USING btree (phase_id);

CREATE TABLE public.team_phase_groups (
    phase_id uuid NOT NULL,
    team_id uuid NOT NULL,
    group_name character varying(30) NOT NULL,
    CONSTRAINT team_phase_groups_pkey PRIMARY KEY (phase_id, team_id),
    CONSTRAINT team_phase_groups_phase_id_fkey FOREIGN KEY (phase_id) REFERENCES public.season_phases(id) ON DELETE CASCADE,
    CONSTRAINT team_phase_groups_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id) ON DELETE CASCADE
);
CREATE INDEX idx_team_phase_groups_team ON public.team_phase_groups USING btree (team_id);

-- migrate:down
DROP TABLE public.team_phase_groups;
DROP INDEX public.idx_fixtures_phase;
ALTER TABLE public.fixtures DROP CONSTRAINT fixtures_phase_id_fkey;
ALTER TABLE public.fixtures DROP COLUMN phase_id;
DROP TABLE public.season_phases;
