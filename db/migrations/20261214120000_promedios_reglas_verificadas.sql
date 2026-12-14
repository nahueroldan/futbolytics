-- migrate:up
-- Reglamento de descenso 2026 verificado con fuentes SECUNDARIAS (decision del dueño,
-- 2026-12-14): ESPN Deportes (2026-11-09), Diario de Cuyo (2025-11-11) y El Economista
-- (2026-11-03). La verificacion contra el PDF oficial de la AFA (RGCF.pdf: art. 93,
-- art. 26.2 de la LPF y art. 111) sigue PENDIENTE. Solo toca 2026 y solo si todavia no
-- esta verificado (idempotente; no pisa una verificacion posterior). 2027 NO se marca:
-- la ventana 2025-2027 no esta confirmada. No afirma cancha neutral, 72 horas, alargue
-- ni diferencia de gol (ninguna tiene articulo citado).
-- Misma sentencia (sin `public.`) que el final de db/seeds/lpf-promedios.sql; un test
-- unitario verifica que no se separen.
UPDATE public.season_rules r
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
  FROM public.seasons s
  JOIN public.leagues l ON l.id = s.league_id AND l.slug = 'liga-profesional'
 WHERE s.id = r.season_id
   AND s.name = '2026'
   AND r.verified_at IS NULL;

-- migrate:down
-- Datos de referencia: no se revierten (la verificacion es un hecho ya registrado). Sin efecto.
SELECT 1;
