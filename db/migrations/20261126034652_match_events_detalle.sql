-- migrate:up
-- Detalle del partido (goles y tarjetas) que ESPN informa en `details[]` del
-- scoreboard. Expand: solo agrega columnas nullable, un tipo y un indice unico;
-- el deploy anterior (que no lee esta tabla) sigue funcionando.
--
-- El jugador se guarda como texto (nombre y dorsal tal como los informa la fuente):
-- no se mapea por nombre a `players`, por eso `player_id` queda sin usar.
-- `external_id` = `<id del partido en ESPN>:<orden>` y da idempotencia: el writer
-- reemplaza el conjunto de eventos de cada partido en una transaccion.

ALTER TABLE public.match_events
    ADD COLUMN player_name text,
    ADD COLUMN jersey smallint,
    ADD COLUMN external_id text,
    ADD COLUMN seq smallint NOT NULL DEFAULT 0;

ALTER TABLE public.match_events
    ADD CONSTRAINT match_events_jersey_check CHECK (jersey IS NULL OR jersey >= 0);

-- Se agrega `penalty_goal` (gol de penal) a los tipos existentes.
ALTER TABLE public.match_events DROP CONSTRAINT match_events_type_check;
ALTER TABLE public.match_events
    ADD CONSTRAINT match_events_type_check CHECK (((type)::text = ANY ((ARRAY[
        'goal'::character varying, 'penalty_goal'::character varying, 'own_goal'::character varying,
        'yellow_card'::character varying, 'red_card'::character varying, 'second_yellow'::character varying,
        'substitution_in'::character varying, 'substitution_out'::character varying,
        'var_penalty'::character varying, 'penalty_missed'::character varying])::text[])));

-- Un evento de la fuente no se repite dentro de un partido. El indice por
-- partido ya existe (`idx_match_events_fixture`).
CREATE UNIQUE INDEX match_events_fixture_external_uidx
    ON public.match_events (fixture_id, external_id)
    WHERE external_id IS NOT NULL;

COMMENT ON COLUMN public.match_events.player_name IS 'Nombre del jugador como texto, tal como lo informa la fuente (sin mapear a players)';
COMMENT ON COLUMN public.match_events.jersey IS 'Dorsal (numero de camiseta) segun la fuente; null si no lo informa';
COMMENT ON COLUMN public.match_events.seq IS 'Orden cronologico dentro del partido (desempata el mismo minuto)';
COMMENT ON COLUMN public.match_events.external_id IS 'Clave idempotente: <id partido en la fuente>:<orden>';

-- migrate:down
UPDATE public.match_events SET type = 'goal' WHERE type = 'penalty_goal';
DROP INDEX public.match_events_fixture_external_uidx;
ALTER TABLE public.match_events DROP CONSTRAINT match_events_type_check;
ALTER TABLE public.match_events
    ADD CONSTRAINT match_events_type_check CHECK (((type)::text = ANY ((ARRAY[
        'goal'::character varying, 'own_goal'::character varying, 'yellow_card'::character varying,
        'red_card'::character varying, 'second_yellow'::character varying,
        'substitution_in'::character varying, 'substitution_out'::character varying,
        'var_penalty'::character varying, 'penalty_missed'::character varying])::text[])));
ALTER TABLE public.match_events DROP CONSTRAINT match_events_jersey_check;
ALTER TABLE public.match_events
    DROP COLUMN seq,
    DROP COLUMN external_id,
    DROP COLUMN jersey,
    DROP COLUMN player_name;
