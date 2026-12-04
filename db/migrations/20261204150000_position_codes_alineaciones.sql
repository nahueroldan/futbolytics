-- migrate:up
-- Codigos finos de posicion que ESPN usa en las alineaciones (summary?event=) y no estaban
-- en la carga inicial: CD (central), CM (volante central), M (volante), LF/RF (delanteros
-- por banda). Medidos en 13 partidos reales de arg.1. Sin ellos el grupo de posicion de esos
-- titulares quedaria vacio. Idempotente; son datos de referencia (sin FK desde las alineaciones).
INSERT INTO public.position_codes (code, position_group, description, sort_order) VALUES
    ('CD', 'DEF', 'Central',                 20),
    ('CM', 'MID', 'Volante central',         21),
    ('M',  'MID', 'Mediocampista',           22),
    ('LF', 'FWD', 'Delantero izquierdo',     23),
    ('RF', 'FWD', 'Delantero derecho',       24)
ON CONFLICT (code) DO NOTHING;

-- migrate:down
-- Datos de referencia: no se borran (pueden estar referenciados por alineaciones).
SELECT 1;
