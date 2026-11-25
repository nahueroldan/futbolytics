-- migrate:up
ALTER TABLE public.sync_log
    ADD COLUMN mode text,
    ADD COLUMN payload_hash text,
    ADD COLUMN warnings jsonb DEFAULT '[]'::jsonb,
    ADD COLUMN source_used text;

CREATE TABLE public.data_quality_issues (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    kind text NOT NULL,
    entity_type text,
    entity_id text,
    source text,
    details jsonb,
    first_seen timestamp with time zone DEFAULT now() NOT NULL,
    last_seen timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    CONSTRAINT data_quality_issues_pkey PRIMARY KEY (id)
);
CREATE INDEX idx_data_quality_issues_open ON public.data_quality_issues USING btree (kind, entity_type, entity_id) WHERE resolved_at IS NULL;

-- Un equipo interno tiene a lo sumo un mapeo por fuente.
CREATE UNIQUE INDEX uq_source_mappings_team_internal ON public.source_mappings USING btree (source, entity_type, internal_id) WHERE (entity_type)::text = 'team';

-- migrate:down
DROP INDEX public.uq_source_mappings_team_internal;
DROP TABLE public.data_quality_issues;
ALTER TABLE public.sync_log
    DROP COLUMN mode,
    DROP COLUMN payload_hash,
    DROP COLUMN warnings,
    DROP COLUMN source_used;
