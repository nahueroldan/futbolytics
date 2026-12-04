-- Seed idempotente: posiciones normalizadas (grupo), traducciones es/en y codigos finos de ESPN.
-- Reutiliza los codigos del seed legacy (GK, DEF, MID, FWD) para no romper las FK existentes
-- (players.position, player_team_seasons.position_code). Etiquetas: Arquero, Defensor,
-- Mediocampista, Delantero.

INSERT INTO positions (code, label, description, sort_order) VALUES
    ('GK',  'Goalkeeper', 'Arquero',        1),
    ('DEF', 'Defender',   'Defensor',       2),
    ('MID', 'Midfielder', 'Mediocampista',  3),
    ('FWD', 'Forward',    'Delantero',      4)
ON CONFLICT (code) DO NOTHING;

INSERT INTO position_translations (position_code, locale, label) VALUES
    ('GK',  'es', 'Arquero'),
    ('GK',  'en', 'Goalkeeper'),
    ('DEF', 'es', 'Defensor'),
    ('DEF', 'en', 'Defender'),
    ('MID', 'es', 'Mediocampista'),
    ('MID', 'en', 'Midfielder'),
    ('FWD', 'es', 'Delantero'),
    ('FWD', 'en', 'Forward')
ON CONFLICT DO NOTHING;

-- Codigo fino de ESPN -> grupo. SUB (suplente) no tiene grupo: se toma del roster.
INSERT INTO position_codes (code, position_group, description, sort_order) VALUES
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
    ('SUB',  NULL,  'Suplente',                19),
    ('CD',   'DEF', 'Central',                 20),
    ('CM',   'MID', 'Volante central',         21),
    ('M',    'MID', 'Mediocampista',           22),
    ('LF',   'FWD', 'Delantero izquierdo',     23),
    ('RF',   'FWD', 'Delantero derecho',       24)
ON CONFLICT (code) DO NOTHING;
