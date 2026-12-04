-- migrate:up
-- Re-backfill idempotente: entre la migracion EXPAND (20261203120000) y el deploy
-- del pipeline por liga, el sync anterior pudo escribir filas sin league_id. Todo lo
-- que sigue sin liga es de la Liga Profesional (la unica que existia).
UPDATE public.sync_log
SET league_id = (SELECT id FROM public.leagues WHERE slug = 'liga-profesional')
WHERE league_id IS NULL;
UPDATE public.data_quality_issues
SET league_id = (SELECT id FROM public.leagues WHERE slug = 'liga-profesional')
WHERE league_id IS NULL;

-- migrate:down
-- Dato sin esquema: no hay forma segura de distinguir las filas re-etiquetadas. No-op.
SELECT 1;
