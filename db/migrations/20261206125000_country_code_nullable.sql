-- migrate:up
-- Fase EXPAND (solo afloja): `country_code` pasa a admitir NULL en `leagues` y `teams`.
-- Una competencia internacional (Copa Libertadores) no tiene pais, y un equipo cuyo
-- pais no se pudo verificar queda en NULL en vez de inventar uno. El codigo viejo
-- sigue funcionando: siempre escribe un valor, y la LPF no cambia. Las FK a
-- `countries(code)` y el indice `idx_teams_country_code` se mantienen (una FK
-- admite NULL). Idempotente: DROP NOT NULL sobre una columna ya nullable no hace nada.
-- No hay CONTRACT: NOT NULL no vuelve.
ALTER TABLE public.leagues ALTER COLUMN country_code DROP NOT NULL;
ALTER TABLE public.teams ALTER COLUMN country_code DROP NOT NULL;

-- migrate:down
-- Falla si ya hay filas con country_code NULL (no se inventa un pais): completarlas
-- o borrarlas antes de volver atras.
ALTER TABLE public.teams ALTER COLUMN country_code SET NOT NULL;
ALTER TABLE public.leagues ALTER COLUMN country_code SET NOT NULL;
