-- Seed idempotente: Liga Profesional Argentina, temporadas 2025 y 2026 y sus fases.
-- La temporada actual (is_current) es 2026, la que maneja el pipeline
-- (liga-profesional); la 2025 queda como historica (el UPDATE al final de la
-- seccion 2026 deja is_current solo en 2026).
-- starts_on/ends_on quedan NULL: fechas reales a confirmar.
-- Los flags counts_for_* de los playoffs/desempate son una suposicion a confirmar con el reglamento.

INSERT INTO countries (code, name)
VALUES ('AR', 'Argentina')
ON CONFLICT (code) DO NOTHING;

INSERT INTO leagues (slug, country_code, tier, type, scope)
VALUES ('liga-profesional', 'AR', 1, 'league', 'ar')
ON CONFLICT (slug) DO NOTHING;

-- Idempotente: asegura el ambito aunque la liga ya existiera sin scope.
UPDATE leagues SET scope = 'ar' WHERE slug = 'liga-profesional' AND scope IS NULL;

INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
SELECT l.id, '2025', 2025, 2025, true
FROM leagues l
WHERE l.slug = 'liga-profesional'
  AND NOT EXISTS (SELECT 1 FROM seasons s WHERE s.league_id = l.id AND s.name = '2025');

INSERT INTO season_phases (season_id, slug, name, kind, counts_for_annual, counts_for_relegation, tournament, legs)
SELECT s.id, p.slug, p.name, p.kind, p.counts_for_annual, p.counts_for_relegation, p.tournament, p.legs
FROM seasons s
JOIN leagues l ON l.id = s.league_id AND l.slug = 'liga-profesional'
CROSS JOIN (VALUES
    ('apertura',           'Torneo Apertura (fase de zonas)',  'regular',  true, true, 'apertura', 1),
    ('apertura-playoffs',  'Torneo Apertura (playoffs)',       'playoff',  false, false, 'apertura', 1),
    ('clausura',           'Torneo Clausura (fase de zonas)',  'regular',  true, true, 'clausura', 1),
    ('clausura-playoffs',  'Torneo Clausura (playoffs)',       'playoff',  false, false, 'clausura', 1)
) AS p(slug, name, kind, counts_for_annual, counts_for_relegation, tournament, legs)
WHERE s.name = '2025'
ON CONFLICT (season_id, slug) DO UPDATE
SET tournament = COALESCE(season_phases.tournament, EXCLUDED.tournament),
    legs = COALESCE(season_phases.legs, EXCLUDED.legs);

-- ---------------------------------------------------------------------------
-- Temporada 2026 (actual). ESPN devuelve para 2025 y 2026 los mismos cuatro
-- bloques: Apertura y Clausura, cada uno con fase de zonas (A/B) y playoffs
-- (octavos, cuartos, semifinal, final). Los slugs de fase se mantienen.
-- ---------------------------------------------------------------------------
INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
SELECT l.id, '2026', 2026, 2026, false
FROM leagues l
WHERE l.slug = 'liga-profesional'
  AND NOT EXISTS (SELECT 1 FROM seasons s WHERE s.league_id = l.id AND s.name = '2026');

-- Idempotente: la temporada actual es 2026.
UPDATE seasons s
SET is_current = (s.name = '2026')
FROM leagues l
WHERE l.id = s.league_id AND l.slug = 'liga-profesional' AND s.name IN ('2025', '2026');

INSERT INTO season_phases (season_id, slug, name, kind, counts_for_annual, counts_for_relegation, tournament, legs)
SELECT s.id, p.slug, p.name, p.kind, p.counts_for_annual, p.counts_for_relegation, p.tournament, p.legs
FROM seasons s
JOIN leagues l ON l.id = s.league_id AND l.slug = 'liga-profesional'
CROSS JOIN (VALUES
    ('apertura',           'Torneo Apertura (fase de zonas)',  'regular',  true, true, 'apertura', 1),
    ('apertura-playoffs',  'Torneo Apertura (playoffs)',       'playoff',  false, false, 'apertura', 1),
    ('clausura',           'Torneo Clausura (fase de zonas)',  'regular',  true, true, 'clausura', 1),
    ('clausura-playoffs',  'Torneo Clausura (playoffs)',       'playoff',  false, false, 'clausura', 1)
) AS p(slug, name, kind, counts_for_annual, counts_for_relegation, tournament, legs)
WHERE s.name = '2026'
ON CONFLICT (season_id, slug) DO UPDATE
SET tournament = COALESCE(season_phases.tournament, EXCLUDED.tournament),
    legs = COALESCE(season_phases.legs, EXCLUDED.legs);
