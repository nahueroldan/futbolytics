-- migrate:up
-- Las rondas del reducido de Primera Nacional y de los playoffs de ascenso de Primera B
-- se juegan en parte a ida y vuelta (medido sobre el backfill real de ESPN: `leg` y
-- `tie_key` llegan cargados). Con `legs = 1` el pipeline toma el partido con la localia
-- invertida como correccion de localia (write.ts) en vez de como la otra pierna.
-- Solo cambia datos de referencia; idempotente.
UPDATE public.season_phases p
SET legs = 2
FROM public.seasons s, public.leagues l
WHERE p.season_id = s.id AND s.league_id = l.id
  AND l.scope = 'ar'
  AND ((l.slug = 'ar-primera-nacional' AND p.slug = 'reducido')
    OR (l.slug = 'ar-primera-b' AND p.slug = 'ascenso'))
  AND p.legs IS DISTINCT FROM 2;

-- migrate:down
UPDATE public.season_phases p
SET legs = 1
FROM public.seasons s, public.leagues l
WHERE p.season_id = s.id AND s.league_id = l.id
  AND l.scope = 'ar'
  AND ((l.slug = 'ar-primera-nacional' AND p.slug = 'reducido')
    OR (l.slug = 'ar-primera-b' AND p.slug = 'ascenso'))
  AND p.legs IS DISTINCT FROM 1;
