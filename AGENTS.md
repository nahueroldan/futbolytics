# AGENTS.md

## GitHub Flow

Mismo flujo que challengate y nahuel-landing (skill `github-flow`).

- **main** es la única rama larga y siempre debe estar desplegable. Se parte siempre de `main` actualizado.
- Ramas `<tipo>/<alcance>-<slug>` con tipos `feature`, `fix`, `test`, `chore`, `docs` (ej. `feature/banco-equipos`, `fix/sync-reprogramacion`, `chore/flujo-github-flow`).
- **Nunca se hace push directo a `main`**: los cambios entran solo por pull request hacia `main`.
- Commits en Conventional Commits en español (`feat(alcance): ...`, `fix: ...`) con el footer `Co-Authored-By: Claude <modelo> <noreply@anthropic.com>`. Antes de commitear: `npm run typecheck`, `npx biome ci .`, `npm run test` y `npm run build`.
- PR con `gh pr create --base main` y cuerpo `## Resumen`, `## Pendiente antes de publicar` (si hay algo) y `## Plan de pruebas`; el último renglón es `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. La plantilla está en `.github/pull_request_template.md`.
- Un PR se mergea solo con todos los checks del CI en verde. El merge lo decide el agente `mergeador` (merge commit, nunca `--admin`, `--squash` ni `--rebase`); desde la conversación principal no se mergea.
- Guardas locales (GitHub no ofrece protección de ramas en repos privados con el plan gratuito):
  - `.husky/pre-push` bloquea empujar o borrar `main` y después corre `biome ci`, `typecheck` y `test`. Se activa solo con `npm install` (script `prepare`, husky).
  - `.claude/settings.json` tiene reglas `deny` para `git push origin main*` y los force push.
  - Son un freno local: no impiden pushear desde otro equipo ni desde la web de GitHub.

## develop = playground

- `develop` NO es parte del flujo ni un paso obligatorio: es solo un playground/staging. No se mergea a `main` desde ahí y los PR no pasan por `develop`.
- Sirve para probar migraciones y previews contra el branch de Neon `develop` sin pasar por `main`: Vercel Preview apunta a ese branch y el job `Migrate Neon` del CI aplica las migraciones a él cuando hay push a `develop`.
- No se borra (ni la rama `develop` ni el branch de Neon `develop`) y no se protege.
- Uso: cuando se quiere probar algo, se hace push a `develop` (por ejemplo `git push origin <rama>:develop`); no es un paso del flujo. El código que vale entra a `main` por PR desde su rama `<tipo>/...`.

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
- `.github/workflows/ci.yml`: jobs `Typecheck`, `Lint`, `Tests (Vitest)`, `Build` (sin DB real), `Database Migration` (dbmate sobre un Postgres 17 vacío del runner; sin secrets) y `Migrate Neon` (solo push: `main` migra el branch de Neon `main`; `develop` migra el branch playground `develop`). E2E está deshabilitado (`if: false`).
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

