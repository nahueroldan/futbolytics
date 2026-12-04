-- migrate:up
-- Plantel y alineaciones (fase EXPAND, solo agrega: el deploy anterior sigue funcionando).
-- Reutiliza `players` (equipo ACTUAL en team_id, que sigue NOT NULL), `player_team_seasons`
-- (plantel por temporada; ya trae position_code FK a `positions` y shirt_number) y
-- `source_mappings` (entity_type 'player', source 'espn'). Nunca se empareja por nombre.
-- Stats de temporada: ESPN no las ofrece; se agregan desde `match_lineup_players`.

-- 1. players: nombre corto (ESPN shortName). Se relajan los CHECK de altura y peso
--    (ESPN informa pulgadas/libras convertidas: un arquero de 1,96 m o un peso de 112 kg
--    no deben tumbar el ingest). Aflojar un CHECK es compatible hacia atras.
ALTER TABLE public.players ADD COLUMN short_name character varying(150);
ALTER TABLE public.players DROP CONSTRAINT players_height_cm_check;
ALTER TABLE public.players ADD CONSTRAINT players_height_cm_check
    CHECK (height_cm IS NULL OR (height_cm >= 140 AND height_cm <= 220));
ALTER TABLE public.players DROP CONSTRAINT players_weight_kg_check;
ALTER TABLE public.players ADD CONSTRAINT players_weight_kg_check
    CHECK (weight_kg IS NULL OR (weight_kg >= 40 AND weight_kg <= 140));

COMMENT ON COLUMN public.players.short_name IS 'Nombre corto de la fuente (ESPN shortName), p. ej. L. Messi';
COMMENT ON COLUMN public.players.team_id IS 'Equipo ACTUAL del jugador (se actualiza al sincronizar plantel); el historial va en player_team_seasons';
COMMENT ON COLUMN public.players."position" IS 'Grupo de posicion normalizado (FK a positions: GK, DEF, MID, FWD)';

-- 2. Plantel por temporada: indice para "plantel de un equipo en una temporada".
CREATE INDEX idx_pts_team_season ON public.player_team_seasons (team_id, season_id);

-- 3. Codigos finos de posicion de ESPN -> grupo normalizado. Lookup (se siembra en
--    db/seeds/positions.sql). Las alineaciones guardan el codigo fino como texto SIN FK:
--    un codigo nuevo de ESPN no debe romper el ingest (se resuelve con LEFT JOIN).
CREATE TABLE public.position_codes (
    code character varying(8) PRIMARY KEY,
    position_group character varying(5) REFERENCES public.positions(code),
    description character varying(100) NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL
);
COMMENT ON TABLE public.position_codes IS 'Codigo fino de posicion de ESPN (G, CD-L, CM-R, SUB...) y su grupo normalizado; SUB (suplente) no tiene grupo';

-- 4. Cabecera de alineacion: una por (partido, equipo).
CREATE TABLE public.match_lineups (
    fixture_id uuid NOT NULL REFERENCES public.fixtures(id) ON DELETE CASCADE,
    team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
    formation text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    PRIMARY KEY (fixture_id, team_id),
    CONSTRAINT match_lineups_formation_check
        CHECK (formation IS NULL OR formation ~ '^[0-9]{1,2}(-[0-9]{1,2}){1,5}$')
);
COMMENT ON COLUMN public.match_lineups.formation IS 'Formacion como texto, p. ej. 4-2-3-1 (null si la fuente no la informa)';

-- 5. Jugadores de la alineacion (titulares y suplentes que entraron o quedaron en el banco).
CREATE TABLE public.match_lineup_players (
    fixture_id uuid NOT NULL,
    team_id uuid NOT NULL,
    player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
    is_starter boolean DEFAULT false NOT NULL,
    formation_place smallint,
    position_code text,
    position_group character varying(5) REFERENCES public.positions(code),
    shirt_number smallint,
    minutes smallint,
    subbed_in_minute smallint,
    subbed_out_minute smallint,
    goals smallint DEFAULT 0 NOT NULL,
    assists smallint DEFAULT 0 NOT NULL,
    yellow_cards smallint DEFAULT 0 NOT NULL,
    red_cards smallint DEFAULT 0 NOT NULL,
    shots smallint DEFAULT 0 NOT NULL,
    shots_on_target smallint DEFAULT 0 NOT NULL,
    fouls_committed smallint DEFAULT 0 NOT NULL,
    fouls_suffered smallint DEFAULT 0 NOT NULL,
    saves smallint DEFAULT 0 NOT NULL,
    own_goals smallint DEFAULT 0 NOT NULL,
    offsides smallint DEFAULT 0 NOT NULL,
    PRIMARY KEY (fixture_id, team_id, player_id),
    CONSTRAINT match_lineup_players_lineup_fkey FOREIGN KEY (fixture_id, team_id)
        REFERENCES public.match_lineups(fixture_id, team_id) ON DELETE CASCADE,
    CONSTRAINT match_lineup_players_place_check
        CHECK (formation_place IS NULL OR (is_starter AND formation_place BETWEEN 1 AND 11)),
    CONSTRAINT match_lineup_players_shirt_check CHECK (shirt_number IS NULL OR shirt_number BETWEEN 0 AND 99),
    CONSTRAINT match_lineup_players_minutes_check CHECK (minutes IS NULL OR minutes BETWEEN 0 AND 150),
    CONSTRAINT match_lineup_players_in_check CHECK (subbed_in_minute IS NULL OR subbed_in_minute BETWEEN 0 AND 150),
    CONSTRAINT match_lineup_players_out_check CHECK (subbed_out_minute IS NULL OR subbed_out_minute BETWEEN 0 AND 150),
    CONSTRAINT match_lineup_players_stats_check CHECK (
        goals >= 0 AND assists >= 0 AND yellow_cards >= 0 AND red_cards >= 0 AND shots >= 0
        AND shots_on_target >= 0 AND fouls_committed >= 0 AND fouls_suffered >= 0
        AND saves >= 0 AND own_goals >= 0 AND offsides >= 0)
);

-- Un jugador aparece una sola vez por partido.
CREATE UNIQUE INDEX match_lineup_players_fixture_player_uidx
    ON public.match_lineup_players (fixture_id, player_id);
-- Como mucho un titular por lugar de la formacion (1..11) y equipo en un partido.
CREATE UNIQUE INDEX match_lineup_players_place_uidx
    ON public.match_lineup_players (fixture_id, team_id, formation_place)
    WHERE is_starter AND formation_place IS NOT NULL;
CREATE INDEX idx_match_lineup_players_player ON public.match_lineup_players (player_id);
CREATE INDEX idx_match_lineup_players_fixture ON public.match_lineup_players (fixture_id);

COMMENT ON COLUMN public.match_lineup_players.formation_place IS '1..11 solo para titulares (orden de formacion de ESPN); null para suplentes';
COMMENT ON COLUMN public.match_lineup_players.position_code IS 'Codigo fino de ESPN (G, CD-L, CM-R, SUB...), texto sin FK; ver position_codes';
COMMENT ON COLUMN public.match_lineup_players.position_group IS 'Grupo normalizado (GK, DEF, MID, FWD); null si es suplente sin posicion';
COMMENT ON COLUMN public.match_lineup_players.minutes IS 'Minutos jugados, DERIVADOS (ESPN no los trae) de titularidad y cambios; null si no se pudo derivar';

-- migrate:down
DROP TABLE public.match_lineup_players;
DROP TABLE public.match_lineups;
DROP TABLE public.position_codes;
DROP INDEX public.idx_pts_team_season;
-- Se restauran los CHECK originales sin validar las filas existentes (NOT VALID).
ALTER TABLE public.players DROP CONSTRAINT players_height_cm_check;
ALTER TABLE public.players ADD CONSTRAINT players_height_cm_check
    CHECK (((height_cm >= 150) AND (height_cm <= 210))) NOT VALID;
ALTER TABLE public.players DROP CONSTRAINT players_weight_kg_check;
ALTER TABLE public.players ADD CONSTRAINT players_weight_kg_check
    CHECK (((weight_kg >= 50) AND (weight_kg <= 110))) NOT VALID;
ALTER TABLE public.players DROP COLUMN short_name;
