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

## Architecture: Modular API (Clean Code / DDD)

API routes are organized by domain module under `api/modules/`:

```
api/modules/
  shared/          # Cross-cutting concerns
    types.ts       # Generic response types (PaginatedResponse, ApiResponse)
    helpers.ts     # Shared utilities (resolveLocale, parsePagination)
  leagues/         # League domain module
    types.ts       # Domain types (LeagueWithTranslations, Season, etc.)
    schemas.ts     # Zod schemas for OpenAPI
    repository.ts  # Data access layer (SQL via pg)
    service.ts     # Business logic (translation mapping, pagination)
    routes.ts      # Hono/OpenAPI route definitions
  teams/           # Team domain module
    types.ts
    schemas.ts
    repository.ts
    service.ts
    routes.ts
```

Rules:
- Each module owns its domain logic end-to-end
- Shared code goes in api/modules/shared/
- Route files should be <150 lines (thin controllers)
- Services contain business logic (thick services)
- Repositories contain only data access (parameterized SQL via pg)
- Schemas define API contracts (Zod for OpenAPI)
