-- migrate:up
CREATE TABLE public.relegation_season_totals (
    team_id uuid NOT NULL,
    season_id uuid NOT NULL,
    points integer NOT NULL,
    played integer NOT NULL,
    source character varying(50) NOT NULL,
    source_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT relegation_season_totals_pkey PRIMARY KEY (team_id, season_id),
    CONSTRAINT relegation_season_totals_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id) ON DELETE CASCADE,
    CONSTRAINT relegation_season_totals_season_id_fkey FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE CASCADE,
    CONSTRAINT relegation_season_totals_played_check CHECK (played >= 0)
);

CREATE TABLE public.point_adjustments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    team_id uuid NOT NULL,
    season_id uuid NOT NULL,
    phase_id uuid,
    points integer NOT NULL,
    applies_to text[] DEFAULT '{}'::text[] NOT NULL,
    reason text NOT NULL,
    source_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT point_adjustments_pkey PRIMARY KEY (id),
    CONSTRAINT point_adjustments_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id) ON DELETE CASCADE,
    CONSTRAINT point_adjustments_season_id_fkey FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE CASCADE,
    CONSTRAINT point_adjustments_phase_id_fkey FOREIGN KEY (phase_id) REFERENCES public.season_phases(id) ON DELETE CASCADE
);
CREATE INDEX idx_point_adjustments_team_season ON public.point_adjustments USING btree (team_id, season_id);

-- migrate:down
DROP TABLE public.point_adjustments;
DROP TABLE public.relegation_season_totals;
