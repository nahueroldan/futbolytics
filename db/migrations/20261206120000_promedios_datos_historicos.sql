-- migrate:up
-- Datos de referencia para los promedios de la Liga Profesional (ventana de 3 temporadas).
-- Idempotente: se puede correr N veces y sobre una base vacia (CI) sin romper nada.
-- Misma sentencia que db/seeds/lpf-promedios.sql (sin el prefijo `public.`); un test
-- unitario verifica que no se separen.

-- 1) Equipos que descendieron antes de 2026 y solo hacen falta para el historial de
--    promedios (no estan en la LPF 2026, asi que no aparecen en /equipos: ese listado
--    sale de season_teams de la temporada vigente). ids de ESPN verificados contra
--    standings?season=2024|2025 de arg.1 el 2026-12-06.
INSERT INTO public.teams (slug, name, short_code, country_code)
SELECT v.slug, v.name, v.short_code, 'AR'
FROM (VALUES
    ('godoy-cruz', 'Godoy Cruz', 'GCM'),
    ('san-martin-san-juan', 'San Martín (San Juan)', 'SMSJ')
) AS v(slug, name, short_code)
WHERE EXISTS (SELECT 1 FROM public.countries c WHERE c.code = 'AR')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.source_mappings (source, entity_type, external_id, internal_id)
SELECT 'espn', 'team', v.espn_id, t.id
FROM (VALUES ('6756', 'godoy-cruz'), ('7845', 'san-martin-san-juan')) AS v(espn_id, slug)
JOIN public.teams t ON t.slug = v.slug
ON CONFLICT (source, entity_type, external_id) DO NOTHING;

-- 2) Temporadas: 2024 (historica, solo totales: sin fixtures ni fases) y 2027 (futura,
--    sin fases hasta que arranque). Ninguna es is_current: la vigente sigue siendo 2026.
INSERT INTO public.seasons (league_id, name, year_start, year_end, is_current)
SELECT l.id, y.name, y.year, y.year, false
FROM public.leagues l
CROSS JOIN (VALUES ('2024', 2024), ('2027', 2027)) AS y(name, year)
WHERE l.slug = 'liga-profesional'
  AND NOT EXISTS (SELECT 1 FROM public.seasons s WHERE s.league_id = l.id AND s.name = y.name);

-- 3) Reglamento de descenso 2026 y 2027. PENDIENTE de verificar con el texto oficial de
--    la AFA (verified_at NULL): hay que confirmar by_promedio/by_annual y, sobre todo,
--    `overlap` (que pasa si un club es ultimo en ambas tablas). No afirmar la combinacion en la UI.
INSERT INTO public.season_rules (season_id, rules, source_url)
SELECT s.id,
       jsonb_build_object(
         'points', jsonb_build_object('win', 3, 'draw', 1),
         'tiebreak', jsonb_build_array('PENDIENTE: criterios de desempate de las zonas sin verificar'),
         'relegation', jsonb_build_object(
           'promedio_seasons', 3,
           'by_promedio', 1,
           'by_annual', 1,
           'overlap', 'PENDIENTE de verificar con el texto oficial: si un mismo club es ultimo en ambas tablas, desciende por promedios; que el otro descenso pase al siguiente de la tabla anual (art. 93.1 segun Diario de Cuyo) no esta confirmado, no afirmarlo en la UI',
           'tie', 'Partido desempate en cancha neutral (segun Diario de Cuyo; PENDIENTE de verificar)'
         ),
         'playoffs', jsonb_build_object('per_group', 8)
       ),
       CASE s.name
         WHEN '2026' THEN 'https://www.diariodecuyo.com.ar/pasiondeportiva/que-dice-el-reglamento-en-caso-de-que-san-martin-y-godoy-cruz-deban-jugar-un-desempate-para-no-descender-1797406.html'
         ELSE 'https://eleconomista.com.ar/deportes/el-futbol-argentino-vuelve-cambiar-formato-como-jugara-partir-2027-n99315'
       END
FROM public.seasons s
JOIN public.leagues l ON l.id = s.league_id AND l.slug = 'liga-profesional'
WHERE s.name IN ('2026', '2027')
ON CONFLICT (season_id) DO NOTHING;

-- migrate:down
-- Datos de referencia: no se borran (pueden tener dependientes). Sin efecto.
SELECT 1;
