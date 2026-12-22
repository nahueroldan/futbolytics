-- migrate:up
-- Datos de referencia de las competencias argentinas de ESPN (liga, temporada 2026 y
-- fases): Primera Nacional (arg.2), Primera B (arg.3), Copa Argentina (arg.copa),
-- Supercopa Argentina (arg.supercopa) y Trofeo de Campeones (arg.trofeo_de_la_campeones).
-- Van en una migracion porque los seeds (db/seeds/*.sql) no corren en produccion; el
-- pipeline (`--competition=ar/<slug>`) exige `leagues(scope, slug)` y una temporada
-- actual (ver `resolveSeason` en scripts/pipeline/run.ts).
--
-- NO publica nada: ninguna esta en el catalogo (`lib/competitions.ts`) y todos los
-- perfiles del pipeline estan deshabilitados, asi que ninguna pagina ni el job
-- programado las tocan. Idempotente (ON CONFLICT / NOT EXISTS): repetirla no cambia
-- nada, ni siquiera lo que se haya ajustado a mano despues.
--
-- Fuera de alcance a proposito: arg.copa_de_la_superliga (una sola edicion, 2020) y
-- arg.supercopa.internacional (ESPN no lista equipos).
--
-- El slug lleva el prefijo `ar-` porque `UNIQUE(slug)` de `leagues` sigue vigente
-- (mismo criterio que `conmebol-libertadores`); en la URL sera `ar/<slug sin prefijo>`.
-- `leagues.country_code` tiene FK a `countries`: en una base vacia (CI) 'AR' todavia
-- no existe (lo siembra lpf-phases.sql), en produccion ya esta y no se toca.
INSERT INTO public.countries (code, name)
VALUES ('AR', 'Argentina')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.leagues (slug, country_code, tier, type, scope)
VALUES
    ('ar-primera-nacional',     'AR', 2, 'league', 'ar'),
    ('ar-primera-b',            'AR', 3, 'league', 'ar'),
    ('ar-copa-argentina',       'AR', 1, 'cup',    'ar'),
    ('ar-supercopa-argentina',  'AR', 1, 'cup',    'ar'),
    ('ar-trofeo-de-campeones',  'AR', 1, 'cup',    'ar')
ON CONFLICT DO NOTHING;

INSERT INTO public.seasons (league_id, name, year_start, year_end, is_current)
SELECT l.id, '2026', 2026, 2026, true
FROM public.leagues l
WHERE l.scope = 'ar'
  AND l.slug IN ('ar-primera-nacional', 'ar-primera-b', 'ar-copa-argentina',
                 'ar-supercopa-argentina', 'ar-trofeo-de-campeones')
  AND NOT EXISTS (
      SELECT 1 FROM public.seasons s WHERE s.league_id = l.id AND s.name = '2026'
  );

-- Fases (mapa de slugs de ESPN en scripts/pipeline/profiles/ar-*.ts). Todas son de
-- partido unico (`legs = 1`). Ninguna cuenta para el promedio anual ni el descenso
-- (son flags de la liga profesional).
INSERT INTO public.season_phases (season_id, slug, name, kind, counts_for_annual, counts_for_relegation, tournament, legs)
SELECT s.id, p.slug, p.name, p.kind, false, false, p.tournament, 1
FROM (VALUES
    ('ar-primera-nacional',    'zonas',         'Fase de zonas',        'regular', NULL),
    ('ar-primera-nacional',    'reducido',      'Torneo Reducido',      'playoff', 'reducido'),
    ('ar-primera-nacional',    'final',         'Final',                'playoff', 'reducido'),
    ('ar-primera-b',           'zonas',         'Fase regular',         'regular', NULL),
    ('ar-primera-b',           'ascenso',       'Playoffs de ascenso',  'playoff', 'ascenso'),
    ('ar-primera-b',           'final',         'Finales',              'playoff', 'ascenso'),
    ('ar-copa-argentina',      'eliminatorias', 'Fase final',           'playoff', 'copa-argentina'),
    ('ar-supercopa-argentina', 'final',         'Final',                'playoff', 'supercopa-argentina'),
    ('ar-trofeo-de-campeones', 'final',         'Final',                'playoff', 'trofeo-de-campeones')
) AS p(league_slug, slug, name, kind, tournament)
JOIN public.leagues l ON l.scope = 'ar' AND l.slug = p.league_slug
JOIN public.seasons s ON s.league_id = l.id AND s.name = '2026'
ON CONFLICT (season_id, slug) DO NOTHING;

-- migrate:down
-- Solo borra lo que nadie referencia (partidos, planteles, sync_log...): si el
-- pipeline ya cargo datos de alguna competencia, esos datos se conservan.
DELETE FROM public.season_phases p
USING public.seasons s, public.leagues l
WHERE p.season_id = s.id AND s.league_id = l.id
  AND l.scope = 'ar'
  AND l.slug IN ('ar-primera-nacional', 'ar-primera-b', 'ar-copa-argentina',
                 'ar-supercopa-argentina', 'ar-trofeo-de-campeones')
  AND NOT EXISTS (SELECT 1 FROM public.fixtures f WHERE f.phase_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM public.team_phase_groups g WHERE g.phase_id = p.id);

DELETE FROM public.seasons s
USING public.leagues l
WHERE s.league_id = l.id
  AND l.scope = 'ar'
  AND l.slug IN ('ar-primera-nacional', 'ar-primera-b', 'ar-copa-argentina',
                 'ar-supercopa-argentina', 'ar-trofeo-de-campeones')
  AND NOT EXISTS (SELECT 1 FROM public.season_phases p WHERE p.season_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM public.fixtures f WHERE f.season_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM public.season_teams st WHERE st.season_id = s.id);

DELETE FROM public.leagues l
WHERE l.scope = 'ar'
  AND l.slug IN ('ar-primera-nacional', 'ar-primera-b', 'ar-copa-argentina',
                 'ar-supercopa-argentina', 'ar-trofeo-de-campeones')
  AND NOT EXISTS (SELECT 1 FROM public.seasons s WHERE s.league_id = l.id)
  AND NOT EXISTS (SELECT 1 FROM public.sync_log sl WHERE sl.league_id = l.id)
  AND NOT EXISTS (SELECT 1 FROM public.data_quality_issues d WHERE d.league_id = l.id);
