-- migrate:up
-- Tablas de posiciones derivadas de fixtures (expand: solo vistas nuevas, no toca
-- tablas existentes). Puntos 3/1/0 por ahora; el reglamento real ira en season_rules.

-- Una fila por equipo y partido finished, con el resultado desde su punto de vista.
CREATE VIEW public.v_team_results AS
SELECT f.season_id,
       f.phase_id,
       f.id AS fixture_id,
       f.match_date,
       t.team_id,
       t.gf,
       t.ga,
       CASE WHEN t.gf > t.ga THEN 'W' WHEN t.gf = t.ga THEN 'D' ELSE 'L' END AS result,
       CASE WHEN t.gf > t.ga THEN 3 WHEN t.gf = t.ga THEN 1 ELSE 0 END AS points
  FROM public.fixtures f
 CROSS JOIN LATERAL (VALUES
         (f.home_team_id, f.home_score, f.away_score),
         (f.away_team_id, f.away_score, f.home_score)
       ) AS t(team_id, gf, ga)
 WHERE f.status = 'finished'
   AND f.home_score IS NOT NULL
   AND f.away_score IS NOT NULL;

-- Posiciones por fase y zona. Ajustes: point_adjustments de la fase con
-- applies_to que incluye 'phase'. `tie_unresolved` marca equipos empatados en
-- puntos, diferencia y goles a favor (criterios posteriores aun sin implementar).
CREATE VIEW public.v_phase_standings AS
WITH base AS (
    SELECT p.season_id,
           p.id AS phase_id,
           p.slug AS phase_slug,
           g.group_name,
           g.team_id,
           count(r.fixture_id)::int AS played,
           (count(*) FILTER (WHERE r.result = 'W'))::int AS won,
           (count(*) FILTER (WHERE r.result = 'D'))::int AS drawn,
           (count(*) FILTER (WHERE r.result = 'L'))::int AS lost,
           COALESCE(sum(r.gf), 0)::int AS goals_for,
           COALESCE(sum(r.ga), 0)::int AS goals_against,
           COALESCE(sum(r.points), 0)::int AS base_points
      FROM public.team_phase_groups g
      JOIN public.season_phases p ON p.id = g.phase_id
      LEFT JOIN public.v_team_results r ON r.phase_id = g.phase_id AND r.team_id = g.team_id
     GROUP BY p.season_id, p.id, p.slug, g.group_name, g.team_id
), adj AS (
    SELECT phase_id, team_id, sum(points)::int AS adjustment_points
      FROM public.point_adjustments
     WHERE phase_id IS NOT NULL AND 'phase' = ANY (applies_to)
     GROUP BY phase_id, team_id
), form AS (
    SELECT phase_id, team_id, jsonb_agg(result ORDER BY match_date) AS form
      FROM (SELECT phase_id, team_id, result, match_date,
                   row_number() OVER (PARTITION BY phase_id, team_id ORDER BY match_date DESC) AS rn
              FROM public.v_team_results) x
     WHERE rn <= 5
     GROUP BY phase_id, team_id
), totals AS (
    SELECT b.*,
           COALESCE(a.adjustment_points, 0) AS adjustment_points,
           b.base_points + COALESCE(a.adjustment_points, 0) AS points,
           b.goals_for - b.goals_against AS goal_difference,
           COALESCE(fm.form, '[]'::jsonb) AS form
      FROM base b
      LEFT JOIN adj a ON a.phase_id = b.phase_id AND a.team_id = b.team_id
      LEFT JOIN form fm ON fm.phase_id = b.phase_id AND fm.team_id = b.team_id
)
SELECT season_id, phase_id, phase_slug, group_name, team_id,
       played, won, drawn, lost, goals_for, goals_against, goal_difference,
       base_points, adjustment_points, points, form,
       (rank() OVER (PARTITION BY phase_id, group_name
                     ORDER BY points DESC, goal_difference DESC, goals_for DESC))::int AS "position",
       (count(*) OVER (PARTITION BY phase_id, group_name, points, goal_difference, goals_for)) > 1 AS tie_unresolved
  FROM totals;

-- Tabla anual: suma de las fases con counts_for_annual (mas ajustes anuales:
-- point_adjustments sin fase y con applies_to 'annual').
CREATE VIEW public.v_annual_standings AS
WITH per_team AS (
    SELECT s.season_id, s.team_id,
           sum(s.played)::int AS played,
           sum(s.won)::int AS won,
           sum(s.drawn)::int AS drawn,
           sum(s.lost)::int AS lost,
           sum(s.goals_for)::int AS goals_for,
           sum(s.goals_against)::int AS goals_against,
           sum(s.points)::int AS phase_points
      FROM public.v_phase_standings s
      JOIN public.season_phases p ON p.id = s.phase_id AND p.counts_for_annual
     GROUP BY s.season_id, s.team_id
), adj AS (
    SELECT season_id, team_id, sum(points)::int AS adjustment_points
      FROM public.point_adjustments
     WHERE phase_id IS NULL AND 'annual' = ANY (applies_to)
     GROUP BY season_id, team_id
), form AS (
    SELECT season_id, team_id, jsonb_agg(result ORDER BY match_date) AS form
      FROM (SELECT r.season_id, r.team_id, r.result, r.match_date,
                   row_number() OVER (PARTITION BY r.season_id, r.team_id ORDER BY r.match_date DESC) AS rn
              FROM public.v_team_results r
              JOIN public.season_phases p ON p.id = r.phase_id AND p.counts_for_annual) x
     WHERE rn <= 5
     GROUP BY season_id, team_id
), totals AS (
    SELECT t.season_id, t.team_id, t.played, t.won, t.drawn, t.lost,
           t.goals_for, t.goals_against,
           t.goals_for - t.goals_against AS goal_difference,
           t.phase_points + COALESCE(a.adjustment_points, 0) AS points,
           COALESCE(f.form, '[]'::jsonb) AS form
      FROM per_team t
      LEFT JOIN adj a ON a.season_id = t.season_id AND a.team_id = t.team_id
      LEFT JOIN form f ON f.season_id = t.season_id AND f.team_id = t.team_id
)
SELECT season_id, team_id, played, won, drawn, lost, goals_for, goals_against,
       goal_difference, points, form,
       (rank() OVER (PARTITION BY season_id
                     ORDER BY points DESC, goal_difference DESC, goals_for DESC))::int AS "position",
       (count(*) OVER (PARTITION BY season_id, points, goal_difference, goals_for)) > 1 AS tie_unresolved
  FROM totals;

-- migrate:down
DROP VIEW public.v_annual_standings;
DROP VIEW public.v_phase_standings;
DROP VIEW public.v_team_results;
