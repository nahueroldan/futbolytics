-- migrate:up
-- Datos de referencia de posiciones: el sync de plantel los necesita (FK players.position y
-- player_team_seasons.position_code). Antes vivian solo en db/seeds/positions.sql, que no se
-- corre en el despliegue: el primer sync full en produccion omitio los 30 equipos por la FK.
-- Idempotente (ON CONFLICT DO NOTHING); el seed se mantiene igual para bases locales.
INSERT INTO public.positions (code, label, description, sort_order) VALUES
    ('GK',  'Goalkeeper', 'Arquero',        1),
    ('DEF', 'Defender',   'Defensor',       2),
    ('MID', 'Midfielder', 'Mediocampista',  3),
    ('FWD', 'Forward',    'Delantero',      4)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.position_translations (position_code, locale, label) VALUES
    ('GK',  'es', 'Arquero'),
    ('GK',  'en', 'Goalkeeper'),
    ('DEF', 'es', 'Defensor'),
    ('DEF', 'en', 'Defender'),
    ('MID', 'es', 'Mediocampista'),
    ('MID', 'en', 'Midfielder'),
    ('FWD', 'es', 'Delantero'),
    ('FWD', 'en', 'Forward')
ON CONFLICT DO NOTHING;

INSERT INTO public.position_codes (code, position_group, description, sort_order) VALUES
    ('G',    'GK',  'Arquero',                 1),
    ('SW',   'DEF', 'Líbero',                  2),
    ('CD-L', 'DEF', 'Central izquierdo',       3),
    ('CD-R', 'DEF', 'Central derecho',         4),
    ('LB',   'DEF', 'Lateral izquierdo',       5),
    ('RB',   'DEF', 'Lateral derecho',         6),
    ('DM',   'MID', 'Mediocampista defensivo', 7),
    ('CM-L', 'MID', 'Volante central izquierdo', 8),
    ('CM-R', 'MID', 'Volante central derecho', 9),
    ('LM',   'MID', 'Volante izquierdo',       10),
    ('RM',   'MID', 'Volante derecho',         11),
    ('AM',   'MID', 'Mediapunta',              12),
    ('AM-L', 'MID', 'Mediapunta izquierdo',    13),
    ('AM-R', 'MID', 'Mediapunta derecho',      14),
    ('F',    'FWD', 'Delantero',               15),
    ('CF-L', 'FWD', 'Delantero centro izquierdo', 16),
    ('CF-R', 'FWD', 'Delantero centro derecho', 17),
    ('RCF',  'FWD', 'Delantero centro (RCF)', 18),
    ('SUB',  NULL,  'Suplente',                19)
ON CONFLICT (code) DO NOTHING;

-- migrate:down
-- Datos de referencia: no se borran (pueden estar referenciados por jugadores).
SELECT 1;
