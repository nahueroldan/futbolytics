# AGENTS.md — futbolytics

Project context and conventions for AI agents working on this codebase.

---

## Project Overview

**futbolytics** is a football (soccer) analytics web application built with Next.js 15 App Router. It provides league, team, season, and fixture data with full internationalization support. The app uses Supabase as its primary database, Upstash Redis for caching, and Hono for API route handling.

- **Version**: 0.1.0 (private)
- **Repository root**: `/Users/nahuroldan/Git/futbolytics`

---

## Stack

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router) | 15.3+ |
| UI Library | React | 19.1+ |
| Language | TypeScript (strict) | 5.8+ |
| i18n | next-intl | 4.0+ |
| Database | Supabase | 2.105+ |
| API Framework | Hono | 4.7+ |
| Cache | Upstash Redis | 1.37+ |
| Package Manager | npm | — |
| Deployment | Vercel | — |
| Dev Server | Turbopack | — |

---

## Project Structure

```
futbolytics/
├── app/
│   ├── [locale]/          # Next.js App Router with i18n (locale-based routing)
│   │   ├── layout.tsx     # Root layout (wraps next-intl provider)
│   │   └── page.tsx       # Home page
│   └── api/               # Next.js API route handlers (Hono entry point)
├── api/                   # Hono API application
│   ├── index.ts           # Hono app definition, middleware, route mounting
│   ├── middleware/        # Hono middleware (e.g., cache)
│   └── routes/            # Route handler modules
├── i18n/                  # next-intl configuration
│   └── request.ts         # Intl request config (plugin entry point)
├── lib/                   # Shared utilities and configuration
│   ├── db.ts              # Supabase client (typed with Database generic)
│   ├── i18n.ts            # next-intl routing config (locales, etc.)
│   ├── redis.ts           # Upstash Redis client
│   ├── schema.sql         # Database schema definition
│   └── types.ts           # TypeScript types (mirrors schema.sql)
├── messages/              # i18n translation files (JSON per locale)
├── middleware.ts           # Next.js middleware (next-intl locale routing)
├── .env.example           # Environment variable template
├── next.config.ts         # Next.js config (with next-intl plugin)
├── tsconfig.json          # TypeScript config (strict, path alias @/*)
└── vercel.json            # Vercel deployment config
```

### Path Alias

TypeScript is configured with `"@/*": ["./*"]`. Use `@/lib/db` instead of `../../lib/db`.

---

## Commands

```bash
npm run dev        # Start dev server with Turbopack
npm run build      # Production build
npm run start      # Start production server
npm run lint       # ESLint (next lint)
npm run typecheck  # TypeScript type checking (tsc --noEmit)
```

---

## Conventions

### Component Architecture

- **Server Components by default** — only add `"use client"` when you need React hooks, browser APIs, or interactivity (event handlers, state).
- **Named exports preferred** for tree-shaking. Default exports only when file convention requires it (e.g., `page.tsx`, `layout.tsx`).
- **Co-locate state** — lift state only when shared across components.

### i18n (next-intl)

- **All user-facing strings must use next-intl** — never hardcode display text.
- Locale routing is handled by `app/[locale]/` with middleware matching.
- Translation files live in `messages/` (one JSON per locale).
- The next-intl plugin is configured in `next.config.ts` via `./i18n/request.ts`.

### API Routes (Hono)

- The Hono app is defined in `api/index.ts` with base path `/api`.
- Routes are organized in `api/routes/` and mounted via `app.route()`.
- Middleware (e.g., caching) is applied in `api/middleware/`.
- A `/health` endpoint is already defined.
- All API routes have a cache middleware applied to GET requests.

### Database (Supabase)

- The Supabase client is exported from `@/lib/db` — import and use it, don't create new clients.
- Types are defined in `@/lib/types.ts` and kept in sync with `@/lib/schema.sql`.
- The client is typed with the `Database` generic: `SupabaseClient<Database>`.
- Environment validation: `db.ts` throws if `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` are missing.

### Caching (Upstash Redis)

- Redis client is in `@/lib/redis.ts`.
- Cache middleware is applied at the Hono app level for GET routes.

### TypeScript

- **Strict mode enabled** — no `any`, no `as` unless absolutely necessary (add a `// reason:` comment if used).
- Types mirror the database schema — keep `types.ts` in sync with `schema.sql`.
- Path alias `@/*` is available for all imports.

### Styling

- No CSS framework or styling system is currently configured.
- Follow existing code style when adding styles.

### Linting & Formatting

- ESLint is configured (`next lint`) but no formatter (Prettier/Biome) is set up.
- Follow the existing code style in the codebase (2-space indentation, double quotes, trailing commas).

---

## Agent Rules

1. **Never edit files without explicit user confirmation** — always propose changes first and wait for approval.
2. **Respect i18n** — all user-facing strings must use next-intl. Never hardcode text in components or pages.
3. **Server Components by default** — use `"use client"` only when necessary (hooks, browser APIs, interactivity).
4. **TypeScript strict** — no `any`, no `as` unless absolutely necessary with a `// reason:` comment.
5. **API routes use Hono** — new API endpoints should follow Hono patterns in `api/routes/`, not Next.js route handlers in `app/api/`.
6. **Supabase for data** — use the Supabase client from `@/lib/db` for database operations. Do not create new client instances.
7. **No linter/formatter configured yet** — follow existing code style (2-space indent, double quotes, trailing commas).
8. **Path alias** — use `@/` for imports instead of relative paths.
9. **Types in sync** — when modifying the database schema, update both `schema.sql` and `types.ts`.

---

## Environment Setup

### Required Environment Variables

Copy `.env.example` to `.env.local` and fill in the values:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Upstash Redis
UPSTASH_REDIS_REST_URL=https://your-redis.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-token
```

### Database Schema

The database schema is defined in `lib/schema.sql`. Key tables:

| Table | Purpose |
|---|---|
| `leagues` | Football leagues/competitions |
| `teams` | Football clubs |
| `seasons` | League seasons (linked to leagues) |
| `fixtures` | Matches (linked to seasons and teams) |
| `translations` | General key-value translations |
| `league_translations` | Localized league names/descriptions |
| `team_translations` | Localized team names |

### Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase and Upstash credentials

# 3. Start development server
npm run dev
```
