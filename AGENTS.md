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

## Migraciones (dbmate)

- Fuente de verdad del schema: `db/migrations` (`-- migrate:up` / `-- migrate:down`).
- Comandos: `npm run db:migrate`, `npm run db:status`, `npm run db:new <nombre>`.
- `db/legacy-supabase-migrations/` es historial de referencia; no se ejecuta.
- `lib/schema.sql` está obsoleto.
- Scripts TypeScript se ejecutan con `tsx` (devDependency local).
