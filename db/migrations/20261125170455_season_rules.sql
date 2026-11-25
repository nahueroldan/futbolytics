-- migrate:up
CREATE TABLE public.season_rules (
    season_id uuid NOT NULL,
    rules jsonb NOT NULL,
    source_url text NOT NULL,
    verified_at date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT season_rules_pkey PRIMARY KEY (season_id),
    CONSTRAINT season_rules_season_id_fkey FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE CASCADE
);
CREATE TRIGGER trg_season_rules_updated_at BEFORE UPDATE ON public.season_rules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- migrate:down
DROP TABLE public.season_rules;
