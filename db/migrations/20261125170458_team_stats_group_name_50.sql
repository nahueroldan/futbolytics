-- migrate:up
ALTER TABLE public.team_season_stats ALTER COLUMN group_name TYPE character varying(50);

-- migrate:down
ALTER TABLE public.team_season_stats ALTER COLUMN group_name TYPE character varying(10);
