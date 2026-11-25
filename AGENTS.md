# AGENTS.md

## Git Flow

- **main** — production releases only
- **develop** — integration branch, features merge here
- **feature/** — new features, branch from develop, PR to develop
- **chore/** — maintenance tasks, branch from develop, PR to develop
- **release/** — releases, branch from develop, PR to main

Workflow:
1. Create feature from develop: `git checkout develop && git checkout -b feature/name`
2. Develop, quality check, review
3. Merge feature → develop via PR
4. When ready: create release from develop → PR to main

## Architecture

- Next.js App Router; las páginas consultan Neon Postgres directamente con `lib/db.ts` (driver `pg`).
- No hay API REST pública. `api/index.ts` (Hono, montado en `app/api/[[...route]]`) expone solo:
  - `GET /api/health` (`select 1`, responde `{status, db}`)
  - `POST /api/revalidate` (header `x-revalidate-secret` = `REVALIDATE_SECRET`, comparación en tiempo constante)
- Base de datos: Neon. `DATABASE_URL` (pooled) para la app, `DATABASE_URL_UNPOOLED` para migraciones y scripts.

## CI/CD y deploy

- Deploy: integración Git de Vercel (previews por PR, producción desde `main`). No hay `deploy.yml`.
- `.github/workflows/ci.yml`: jobs `Typecheck`, `Lint`, `Tests (Vitest)`, `Build` (sin DB real), `Database Migration` (dbmate sobre un Postgres 17 vacío del runner; sin secrets) y `Migrate Neon` (solo push a `develop`/`main`, aplica migraciones en Neon con la rama correspondiente). E2E está deshabilitado (`if: false`).
- Secrets de GitHub requeridos: `DATABASE_URL_DEVELOP_UNPOOLED`, `DATABASE_URL_MAIN_UNPOOLED`, `REVALIDATE_SECRET`.
- Env de Vercel requeridas: `DATABASE_URL` por entorno (Production = Neon branch `main`, Preview = Neon branch `develop`) y `REVALIDATE_SECRET`.
- Migraciones a `main`: expand/contract. Deben ser compatibles hacia atrás porque el deploy anterior sigue sirviendo con el schema ya migrado.

## Migraciones (dbmate)

- Fuente de verdad del schema: `db/migrations` (`-- migrate:up` / `-- migrate:down`).
- Comandos: `npm run db:migrate`, `npm run db:status`, `npm run db:new <nombre>`.
- `db/legacy-supabase-migrations/` es historial de referencia; no se ejecuta.
- `lib/schema.sql` está obsoleto.
- Scripts TypeScript se ejecutan con `tsx` (devDependency local).
