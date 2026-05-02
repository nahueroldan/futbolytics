# ⚽ Futbolytics

![Status](https://img.shields.io/badge/status-in%20development-yellow)
![Next.js](https://img.shields.io/badge/Next.js-15-black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)
![License](https://img.shields.io/badge/license-MIT-green)

> Plataforma de resultados de fútbol en tiempo real con soporte multi-idioma, API optimizada con caché Redis y despliegue serverless en Vercel.

## 📋 Descripción

**Futbolytics** es una aplicación web de live scores (resultados en vivo) diseñada para audiencia hispanohablante con soporte completo de internacionalización. Combina un frontend moderno con Next.js 15, una API eficiente construida con Hono, persistencia en Supabase y caché de alto rendimiento con Upstash Redis.

## ✨ Features

- **🌍 Multi-idioma** — Español (es), Inglés (en) y Portugués (pt) con detección automática basada en `Accept-Language` y URL routing
- **⚡ API de datos estáticos con caché Redis** — Endpoints CRUD para ligas y equipos con resolución de traducciones por locale y caché configurable por ruta (TTL de 1h para datos estáticos, 30s para live scores)
- **📡 Live scores en tiempo real** — Actualización periódica vía Vercel Cron (cada 5 min) con soporte futuro para Server-Sent Events (SSE)
- **🚀 Deploy en Vercel (free tier)** — Arquitectura serverless optimizada para el plan gratuito, con crons incluidos

## 🛠️ Stack

| Tecnología | Versión | Propósito |
|---|---|---|
| [Next.js 15](https://nextjs.org/) | 15.3+ | Framework principal, App Router, SSR |
| [Hono](https://hono.dev/) | 4.7+ | API routes ligeras con middleware de caché |
| [Supabase](https://supabase.com/) | 2.105+ | Base de datos PostgreSQL + autenticación |
| [Upstash Redis](https://upstash.com/) | 1.37+ | Caché distribuido con invalidación por recurso |
| [next-intl](https://next-intl.dev/) | 4.0+ | Internacionalización (i18n) con routing |
| [Vercel](https://vercel.com/) | — | Hosting, CI/CD, Cron Jobs |
| [TypeScript](https://www.typescriptlang.org/) | 5.8+ | Tipado estricto en todo el proyecto |
| [React 19](https://react.dev/) | 19.1+ | Biblioteca de UI |

## 📁 Estructura del proyecto

```
futbolytics/
├── app/
│   ├── [locale]/              # Páginas con i18n (layout, page)
│   └── api/
│       ├── [[...route]]/      # Catch-all para Hono API
│       │   └── route.ts       # Handler HTTP methods
│       └── cron/
│           └── update-scores/ # Vercel Cron (cada 5 min)
│               └── route.ts
├── api/
│   ├── index.ts               # App Hono principal + middleware
│   ├── middleware/
│   │   └── cache.ts           # Caché Redis con TTL por ruta
│   └── routes/
│       ├── index.ts           # Registro de rutas
│       ├── leagues.ts         # CRUD ligas + traducciones
│       └── teams.ts           # CRUD equipos + traducciones
├── i18n/
│   └── request.ts             # Config next-intl por request
├── lib/
│   ├── db.ts                  # Cliente Supabase tipado
│   ├── i18n.ts                # Routing y locales
│   ├── redis.ts               # Cliente Upstash + invalidación
│   ├── schema.sql             # Schema completo + seed data
│   └── types.ts               # Tipos TypeScript del schema
├── messages/
│   ├── en.json                # Traducciones UI inglés
│   └── es.json                # Traducciones UI español
├── middleware.ts               # Middleware next-intl (locale detection)
├── next.config.ts              # Configuración Next.js + next-intl
├── vercel.json                 # Cron jobs config
├── .env.example                # Variables de entorno
└── package.json
```

## 🚀 Getting Started

### Prerequisitos

- **Node.js 20+** (recomendado: usar `nvm` o `fnm`)
- **npm** (incluido con Node.js)
- Cuenta en [Supabase](https://supabase.com) (plan free)
- Cuenta en [Upstash](https://upstash.com) (plan free)
- Cuenta en [Vercel](https://vercel.com) (plan free)

### Variables de entorno

Copia el archivo de ejemplo y completa los valores:

```bash
cp .env.example .env.local
```

| Variable | Descripción | Ejemplo |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL de tu proyecto Supabase | `https://xxxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave anónima de Supabase | `eyJ...` |
| `UPSTASH_REDIS_REST_URL` | URL REST de Upstash Redis | `https://xxxxx.upstash.io` |
| `UPSTASH_REDIS_REST_TOKEN` | Token de autenticación Redis | `xxxxx` |

### Instalación y desarrollo local

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar la base de datos (ejecutar schema.sql en Supabase SQL Editor)

# 3. Iniciar servidor de desarrollo
npm run dev
```

La aplicación estará disponible en [http://localhost:3000](http://localhost:3000).

### Build y producción

```bash
# Build de producción
npm run build

# Iniciar servidor de producción
npm run start
```

## 📡 API Endpoints

Todos los endpoints soportan el parámetro `?locale=es|en|pt` para resolución de traducciones. Si no se especifica, se detecta automáticamente del header `Accept-Language`.

### Health check

| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/api/health` | Estado del servicio |

### Ligas (Leagues)

| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/api/leagues` | Listar ligas con paginación |
| `GET` | `/api/leagues/:slug` | Detalle de una liga |
| `GET` | `/api/leagues/:slug/seasons` | Temporadas de una liga |

**Query params (listado):** `?locale=es&country_code=AR&tier=1&page=1&per_page=20`

### Equipos (Teams)

| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/api/teams` | Listar equipos con paginación |
| `GET` | `/api/teams/:slug` | Detalle de un equipo |
| `GET` | `/api/teams/:slug/leagues` | Ligas donde participó el equipo |

**Query params (listado):** `?locale=es&country_code=AR&page=1&per_page=20`

### Cron Jobs

| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/api/cron/update-scores` | Actualización periódica de marcadores (Vercel Cron, cada 5 min) |

### Respuestas

Todas las respuestas siguen este formato:

```json
// Listado (paginado)
{
  "data": [...],
  "meta": { "total": 42, "page": 1, "per_page": 20 }
}

// Detalle
{
  "data": { ... }
}
```

**Headers de caché:** Las respuestas incluyen `X-Cache: HIT|MISS` y `X-Cache-TTL` cuando el caché Redis está activo.

## 🏗️ Arquitectura

```
┌─────────────────────────────────────────────────────┐
│                    Usuario (Browser)                 │
└──────────────────────┬──────────────────────────────┘
                       │
              ┌────────▼────────┐
              │   next-intl     │ ← Detección de locale
              │   middleware    │   (URL / Accept-Language)
              └────────┬────────┘
                       │
          ┌────────────┴────────────┐
          ▼                         ▼
┌───────────────────┐     ┌─────────────────────┐
│   Next.js Pages   │     │   Hono API Routes   │
│   (SSR / RSC)     │     │   /api/*            │
│   [locale]/       │     │                     │
└───────────────────┘     └──────────┬──────────┘
                                     │
                          ┌──────────▼──────────┐
                          │   Cache Middleware  │
                          │   (Upstash Redis)   │
                          │   TTL: 30s - 3600s  │
                          └──────────┬──────────┘
                                     │
                          ┌──────────▼──────────┐
                          │    Supabase (DB)    │
                          │   PostgreSQL        │
                          │   leagues, teams,   │
                          │   fixtures, seasons │
                          └─────────────────────┘

┌─────────────────────────────────────────────────┐
│           Vercel Cron (cada 5 min)              │
│   /api/cron/update-scores → Live scores         │
└─────────────────────────────────────────────────┘
```

## 🗺️ Roadmap

| Milestone | Estado | Descripción |
|---|---|---|
| **M1: Base** | ✅ Completado | Next.js 15 App Router + i18n (es/en) + Hono API routes |
| **M2: Data Layer** | ✅ Completado | Supabase schema + CRUD endpoints + caché Redis + paginación |
| **M3: Live Scores** | 🚧 Pendiente | Integración API externa + SSE + cron de actualización |
| **M4: Frontend** | 🚧 Pendiente | Páginas de ligas, equipos, partidos en vivo, tabla de posiciones |
| **M5: Quality + Deploy** | 🚧 Pendiente | Tests (unit + E2E) + CI/CD + deploy a producción |

## 🤝 Contributing

Este proyecto sigue **GitHub Flow** y **Conventional Commits**.

### Flujo de trabajo

1. Haz fork del repositorio
2. Crea una rama desde `main`: `git checkout -b feat/tu-feature`
3. Haz commits siguiendo [Conventional Commits](https://www.conventionalcommits.org/):
   ```
   feat(scope): descripción en imperativo
   ```
4. Push a tu fork: `git push origin feat/tu-feature`
5. Abre un Pull Request

### Tipos de commit

| Tipo | Uso |
|---|---|
| `feat` | Nueva funcionalidad |
| `fix` | Corrección de bug |
| `refactor` | Refactorización sin cambio de comportamiento |
| `perf` | Mejora de rendimiento |
| `docs` | Solo documentación |
| `test` | Solo tests |
| `chore` | Mantenimiento, dependencias |

### Convenciones de ramas

| Prefijo | Ejemplo |
|---|---|
| `feat/` | `feat/live-scores-sse` |
| `fix/` | `fix/league-pagination` |
| `refactor/` | `refactor/cache-middleware` |
| `docs/` | `docs/api-endpoints` |
| `chore/` | `chore/bump-hono-5` |

## 📄 License

[MIT](LICENSE) © nahueroldan
