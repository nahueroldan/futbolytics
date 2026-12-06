-- migrate:up
-- Datos de referencia de la Copa Libertadores 2026 (liga, temporada y fases). Van en
-- una migracion porque los seeds (db/seeds/*.sql) no corren en produccion; el
-- pipeline (`--competition=conmebol/libertadores`) exige `leagues(scope, slug)` y una
-- temporada actual (ver `resolveSeason` en scripts/pipeline/run.ts).
--
-- NO publica nada: la competencia sigue fuera del catalogo (`lib/competitions.ts`) y
-- el perfil del pipeline esta deshabilitado, asi que ninguna pagina ni el job
-- programado la tocan. Idempotente (ON CONFLICT / NOT EXISTS): repetirla no cambia
-- nada, ni siquiera lo que se haya ajustado a mano despues.
--
-- Liga internacional: sin pais (`country_code` NULL, ver 20261206125000) y ambito
-- 'conmebol'. El slug lleva el ambito porque `UNIQUE(slug)` de `leagues` sigue vigente.
INSERT INTO public.leagues (slug, country_code, tier, type, scope)
VALUES ('conmebol-libertadores', NULL, 1, 'cup', 'conmebol')
ON CONFLICT DO NOTHING;

INSERT INTO public.seasons (league_id, name, year_start, year_end, is_current)
SELECT l.id, '2026', 2026, 2026, true
FROM public.leagues l
WHERE l.scope = 'conmebol' AND l.slug = 'conmebol-libertadores'
  AND NOT EXISTS (
      SELECT 1 FROM public.seasons s WHERE s.league_id = l.id AND s.name = '2026'
  );

-- Fases (mapa de slugs de ESPN en scripts/pipeline/profiles/conmebol-libertadores.ts).
-- `legs = 2` en las fases donde el mismo par se repite con la localia invertida
-- (ida y vuelta de las eliminatorias y de la fase de grupos); la final es partido unico
-- y por eso es una fase propia (`legs` es por fase). Ninguna cuenta para el promedio
-- anual ni el descenso (son flags de la liga profesional).
INSERT INTO public.season_phases (season_id, slug, name, kind, counts_for_annual, counts_for_relegation, tournament, legs)
SELECT s.id, p.slug, p.name, p.kind, false, false, 'libertadores', p.legs
FROM public.seasons s
JOIN public.leagues l ON l.id = s.league_id
 AND l.scope = 'conmebol' AND l.slug = 'conmebol-libertadores'
CROSS JOIN (VALUES
    ('previa',        'Fases previas',     'playoff', 2),
    ('grupos',        'Fase de grupos',    'regular', 2),
    ('eliminatorias', 'Fase final',        'playoff', 2),
    ('final',         'Final',             'playoff', 1)
) AS p(slug, name, kind, legs)
WHERE s.name = '2026'
ON CONFLICT (season_id, slug) DO NOTHING;

-- migrate:down
-- Solo borra lo que nadie referencia (partidos, planteles, sync_log...): si el
-- pipeline ya cargo datos de la competencia, esos datos se conservan.
DELETE FROM public.season_phases p
USING public.seasons s, public.leagues l
WHERE p.season_id = s.id AND s.league_id = l.id
  AND l.scope = 'conmebol' AND l.slug = 'conmebol-libertadores'
  AND NOT EXISTS (SELECT 1 FROM public.fixtures f WHERE f.phase_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM public.team_phase_groups g WHERE g.phase_id = p.id);

DELETE FROM public.seasons s
USING public.leagues l
WHERE s.league_id = l.id
  AND l.scope = 'conmebol' AND l.slug = 'conmebol-libertadores'
  AND NOT EXISTS (SELECT 1 FROM public.season_phases p WHERE p.season_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM public.fixtures f WHERE f.season_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM public.season_teams st WHERE st.season_id = s.id);

DELETE FROM public.leagues l
WHERE l.scope = 'conmebol' AND l.slug = 'conmebol-libertadores'
  AND NOT EXISTS (SELECT 1 FROM public.seasons s WHERE s.league_id = l.id)
  AND NOT EXISTS (SELECT 1 FROM public.sync_log sl WHERE sl.league_id = l.id)
  AND NOT EXISTS (SELECT 1 FROM public.data_quality_issues d WHERE d.league_id = l.id);
