# AGENTS.md

## GitHub Flow

- **main** es la única rama larga y siempre debe estar desplegable.
- Se trabaja en ramas `feat/`, `fix/` o `chore/` que salen de `main` y vuelven a `main` por PR. No hay `develop` ni `release/`.
- Commits en Conventional Commits.
- El merge lo hace el agente `mergeador` cuando el CI está en verde y el PR es mergeable. No se pushea directo a `main`.

## Architecture

- Next.js 15 App Router con next-intl (`es`, `en`, prefijo siempre presente). Rutas en `app/[locale]/`: inicio, `tablas/[[...view]]`, `fixture/[[...sel]]`, `equipos`, `equipos/[slug]`, `equipos/[slug]/vs/[rival]`, `metodologia`, `promedios` y `simulador` (estas dos en construcción). También `app/robots.ts` y `app/sitemap.ts` (el sitemap, `metadataBase` y la línea `sitemap` de robots solo se emiten si existe `SITE_URL`; no hay dominio inventado).
- Las páginas son Server Components y consultan Neon Postgres a través de `lib/data/` (fixtures, season, standings, sync, teams, types; se importa desde `@/lib/data`), que usa `lib/db.ts` (driver `pg`). Cálculos puros en `lib/analytics/`.
- Componentes propios en `components/` (tablas, fixture, badges, header, footer, etc.); no hay librería de UI (se eliminó shadcn). Estilos con Tailwind 4; helper `cn` en `lib/utils.ts`.
- No hay API REST pública. `api/index.ts` (Hono, montado en `app/api/[[...route]]`) expone solo:
  - `GET /api/health` (`select 1`, responde `{status, db}`)
  - `POST /api/revalidate` (header `x-revalidate-secret` = `REVALIDATE_SECRET`, comparación en tiempo constante)
- Base de datos: Neon. `DATABASE_URL` (pooled) para la app, `DATABASE_URL_UNPOOLED` para migraciones y scripts.

## CI/CD y deploy

- Deploy: integración Git de Vercel (previews por PR, producción desde `main`). No hay `deploy.yml`.
- `.github/workflows/ci.yml`: jobs `Typecheck`, `Lint`, `Tests (Vitest)`, `Build` (sin DB real), `Database Migration` (dbmate sobre un Postgres 17 vacío del runner; sin secrets) y `Migrate Neon` (solo push; hoy el workflow aún referencia `develop`/`main`, pendiente de alinear con GitHub Flow). E2E está deshabilitado (`if: false`).
- Secrets de GitHub requeridos: `DATABASE_URL_DEVELOP_UNPOOLED`, `DATABASE_URL_MAIN_UNPOOLED`, `REVALIDATE_SECRET`.
- Env de Vercel requeridas: `DATABASE_URL` por entorno (Production = Neon branch `main`, Preview = Neon branch `develop`) y `REVALIDATE_SECRET`.
- Migraciones a `main`: expand/contract. Deben ser compatibles hacia atrás porque el deploy anterior sigue sirviendo con el schema ya migrado.

## Migraciones (dbmate)

- Fuente de verdad del schema: `db/migrations` (`-- migrate:up` / `-- migrate:down`).
- Comandos: `npm run db:migrate`, `npm run db:status`, `npm run db:new <nombre>`.
- `db/legacy-supabase-migrations/` es historial de referencia; no se ejecuta.
- Scripts TypeScript se ejecutan con `tsx` (devDependency local).

## Pipeline de datos (`scripts/pipeline/`)

- Etapas: fetch (`lib/http.ts`) -> parse zod (`sources/*.schema.ts`) -> normalize (`sources/promiedos.ts`, `sources/espn.ts`, tipos en `sources/types.ts`) -> invariantes (`invariants.ts`) -> write (`write.ts`, una transaccion, sin fetch ni try/catch que trague SQL) -> reconcile (`reconcile.ts`). Orquesta `run.ts`: `npm run sync -- --mode=results|full|backfill`.
- Politica de fuentes: Promiedos escribe y ESPN verifica en `full`. Si Promiedos falla (o <80% de partidos mapeables), ESPN actualiza partidos existentes sin crear (en `full`, partidos nuevos sin crear => exit 2). Con `SOURCE_PROMIEDOS_ENABLED=false` o 3 corridas seguidas sin Promiedos, ESPN es primaria completa (crea y reprograma). Excepcion `--espn-bootstrap` en `backfill`. La fecha (`round`) de ESPN se deriva (primera fecha libre para ambos equipos). Score finished distinto entre fuentes: no se sobrescribe, queda `score_conflict`.
- Equipos solo por `source_mappings` (semilla: `db/seeds/team_mappings.json`, `npm run db:seed:mappings`). Sin mapping: `unmapped_team` y el partido se omite. Nunca emparejar por nombre (ILIKE).
- Un partido finished nunca vuelve atras; los goles 0 se guardan como 0; la identidad del partido es `(phase_id, home, away)` y una reprogramacion actualiza `match_date`.
- HTTP: User-Agent honesto, nada de `Origin`/`Referer`/`x-ver` falsos. Si una fuente exige headers de otro cliente, se deja el error y se reporta.
- Tests: unitarios en `tests/unit/pipeline` (capturas en `tests/fixtures/sources`); integracion en `tests/integration/*.int.ts` con `npm run test:integration` (schema temporal en `DATABASE_URL_UNPOOLED`, no corre en `npm run test`).
- Workflow: `.github/workflows/sync.yml`. Atribucion: "Resultados: Promiedos y ESPN. Cálculos propios. Sin afiliación."

## Escudos

- Procedencia: sitio oficial de la Liga Profesional (https://www.ligaprofesional.ar/clubes/<club>/), descargados el 2026-11-25 con `robots.txt` respetado. Mapeo manual slug -> URL en `db/seeds/crest_sources.json` (nunca por substring). Promiedos es la segunda opción si la oficial falla.
- Los escudos son propiedad de sus clubes; se usan solo para identificar equipos en un sitio no comercial. No los uses en otro contexto ni los edites.
- Regenerar: `npm run crests:build` (cortesía: User-Agent `FutbolyticsBot/1.0`, >= 2 s entre requests por host, `robots.txt` primero, sin reintentos ante 403/429; originales fuera del repo en `CRESTS_SRC_DIR`) y `npm run crests:colors` (overrides manuales documentados en `scripts/crests/extract-colors.ts`). `sharp` es devDependency solo para estos scripts.
- Código: `components/team-badge.tsx` (requiere `slug`; sin archivo cae al escudo de iniciales), `lib/teams/` (`getTeamColors(slug)`, `getCrestSrc(slug)`, funciones puras en `color-utils.ts`).
- Baja: el contacto son los issues del repo. Para retirar un escudo: borrar `public/crests/<slug>.webp` y su entrada en `crest_sources.json`, correr `npm run crests:colors`.

