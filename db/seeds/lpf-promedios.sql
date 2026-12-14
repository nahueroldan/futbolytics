-- Seed idempotente de los datos de referencia de promedios (equipos historicos, temporadas
-- 2024 y 2027, reglamento 2026/2027). En produccion lo aplica la migracion
-- 20261206120000_promedios_datos_historicos.sql (los seeds no corren en prod); este archivo
-- es la misma sentencia sin el prefijo `public.` para bases locales, MAS el UPDATE de
-- 20261214120000_promedios_reglas_verificadas.sql (al final; en una base nueva la migracion
-- corre antes de que exista la temporada 2026, asi que el seed tiene que aplicarla despues
-- del INSERT). Un test unitario verifica que seed = migracion 1 + migracion 2.

-- 1) Equipos que descendieron antes de 2026 y solo hacen falta para el historial de
--    promedios (no estan en la LPF 2026, asi que no aparecen en /equipos: ese listado
--    sale de season_teams de la temporada vigente). ids de ESPN verificados contra
--    standings?season=2024|2025 de arg.1 el 2026-12-06.
INSERT INTO teams (slug, name, short_code, country_code)
SELECT v.slug, v.name, v.short_code, 'AR'
FROM (VALUES
    ('godoy-cruz', 'Godoy Cruz', 'GCM'),
    ('san-martin-san-juan', 'San Martín (San Juan)', 'SMSJ')
) AS v(slug, name, short_code)
WHERE EXISTS (SELECT 1 FROM countries c WHERE c.code = 'AR')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
SELECT 'espn', 'team', v.espn_id, t.id
FROM (VALUES ('6756', 'godoy-cruz'), ('7845', 'san-martin-san-juan')) AS v(espn_id, slug)
JOIN teams t ON t.slug = v.slug
ON CONFLICT (source, entity_type, external_id) DO NOTHING;

-- 2) Temporadas: 2024 (historica, solo totales: sin fixtures ni fases) y 2027 (futura,
--    sin fases hasta que arranque). Ninguna es is_current: la vigente sigue siendo 2026.
INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
SELECT l.id, y.name, y.year, y.year, false
FROM leagues l
CROSS JOIN (VALUES ('2024', 2024), ('2027', 2027)) AS y(name, year)
WHERE l.slug = 'liga-profesional'
  AND NOT EXISTS (SELECT 1 FROM seasons s WHERE s.league_id = l.id AND s.name = y.name);

-- 3) Reglamento de descenso 2026 y 2027. PENDIENTE de verificar con el texto oficial de
--    la AFA (verified_at NULL): hay que confirmar by_promedio/by_annual y, sobre todo,
--    `overlap` (que pasa si un club es ultimo en ambas tablas). No afirmar la combinacion en la UI.
INSERT INTO season_rules (season_id, rules, source_url)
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
FROM seasons s
JOIN leagues l ON l.id = s.league_id AND l.slug = 'liga-profesional'
WHERE s.name IN ('2026', '2027')
ON CONFLICT (season_id) DO NOTHING;

-- 4) Reglamento 2026 verificado con fuentes secundarias (ver la migracion
--    20261214120000_promedios_reglas_verificadas.sql). 2027 queda sin verificar.
UPDATE season_rules r
   SET rules = jsonb_set(
         jsonb_set(
           r.rules,
           '{relegation,overlap}',
           to_jsonb('Si un club es último en promedio y en tabla anual, desciende por promedio y el segundo cupo es del siguiente con menos puntos en la tabla anual (art. 93 del Reglamento General AFA; aplicado en 2026: Estudiantes de Río Cuarto por promedio y Aldosivi por tabla anual)'::text)
         ),
         '{relegation,tie}',
         to_jsonb('Si hay igualdad de puntos en posiciones de descenso se juegan partidos de desempate (art. 26.2 del Reglamento de la LPF, que remite al art. 111 del Reglamento General AFA)'::text)
       ),
       source_url = 'https://espndeportes.espn.com/futbol/argentina/nota/_/id/12190419/liga-de-argentina-como-quedo-tabla-descenso-promedios',
       verified_at = DATE '2026-12-14'
  FROM seasons s
  JOIN leagues l ON l.id = s.league_id AND l.slug = 'liga-profesional'
 WHERE s.id = r.season_id
   AND s.name = '2026'
   AND r.verified_at IS NULL;
