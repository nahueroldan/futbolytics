# ⚽ Futbolytics

![Status](https://img.shields.io/badge/status-in%20development-yellow)
![Next.js](https://img.shields.io/badge/Next.js-15-black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)
![License](https://img.shields.io/badge/license-MIT-green)

> Plataforma de resultados de fútbol con soporte multi-idioma, renderizada en Next.js sobre Neon Postgres y desplegada en Vercel.

## 📋 Descripción

**Futbolytics** es una aplicación web de live scores (resultados en vivo) diseñada para audiencia hispanohablante con soporte completo de internacionalización. Next.js 15 (App Router, Server Components) lee directamente de Neon Postgres con `pg`. No hay API pública: solo `/api/health` y `/api/revalidate` (Hono).

## ✨ Features

- **🌍 Multi-idioma** — Español (es), Inglés (en) y Portugués (pt) con detección automática basada en `Accept-Language` y URL routing
- **⚡ Server Components** — Las páginas consultan Neon directamente, sin capa REST intermedia
- **♻️ Revalidación bajo demanda** — `POST /api/revalidate` con `x-revalidate-secret` invalida el caché de las páginas
- **🚀 Deploy en Vercel (free tier)** — Arquitectura serverless

## 🛠️ Stack

| Tecnología | Versión | Propósito |
|---|---|---|
| [Next.js 15](https://nextjs.org/) | 15.3+ | Framework principal, App Router, SSR |
| [Hono](https://hono.dev/) | 4.7+ | Solo `/api/health` y `/api/revalidate` |
| [Neon](https://neon.tech/) | — | Base de datos PostgreSQL serverless (driver `pg`) |
| [dbmate](https://github.com/amacneil/dbmate) | 2.x | Migraciones SQL (`db/migrations`) |
| [next-intl](https://next-intl.dev/) | 4.0+ | Internacionalización (i18n) con routing |
| [Vercel](https://vercel.com/) | — | Hosting, CI/CD |
| [TypeScript](https://www.typescriptlang.org/) | 5.8+ | Tipado estricto en todo el proyecto |
| [React 19](https://react.dev/) | 19.1+ | Biblioteca de UI |

## 📁 Estructura del proyecto

```
futbolytics/
├── app/
│   ├── [locale]/              # Páginas con i18n
│   └── api/[[...route]]/      # Catch-all de Hono (health + revalidate)
├── api/
│   └── index.ts               # App Hono: GET /api/health, POST /api/revalidate
├── db/
│   ├── migrations/            # Migraciones dbmate (fuente de verdad del schema)
│   └── legacy-supabase-migrations/  # Historial previo (solo referencia)
├── lib/
│   ├── db.ts                  # Pool de Postgres (Neon) + helpers de query
│   └── types.ts               # Tipos TypeScript del schema
├── scripts/
│   ├── pipeline/              # Sync: sources/ (promiedos, espn), lib/http, write, reconcile, run
│   └── seed*.ts               # Seeds (SQL + equipos/mappings)
├── .env.example
└── package.json
```

## 🚀 Getting Started

### Prerequisitos

- **Node.js 20+** (recomendado: usar `nvm` o `fnm`)
- **npm** (incluido con Node.js)
- Cuenta en [Neon](https://neon.tech) (plan free)
- Cuenta en [Vercel](https://vercel.com) (plan free)

### Variables de entorno

Copia el archivo de ejemplo y completa los valores:

```bash
cp .env.example .env.local
```

| Variable | Descripción | Ejemplo |
|---|---|---|
| `DATABASE_URL` | Connection string de Neon (pooled), usada por la app | `postgresql://user:pass@ep-xxx-pooler.neon.tech/neondb?sslmode=require` |
| `DATABASE_URL_UNPOOLED` | Connection string directa, usada por migraciones y scripts | `postgresql://user:pass@ep-xxx.neon.tech/neondb?sslmode=require` |
| `REVALIDATE_SECRET` | Secret del header `x-revalidate-secret` de `POST /api/revalidate` | string aleatorio largo |

### Instalación y desarrollo local

```bash
# 1. Instalar dependencias
npm install

# 2. Aplicar las migraciones en Neon (lee DATABASE_URL_UNPOOLED de .env.local)
npm run db:migrate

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

## 📡 Endpoints

No hay API REST pública. Solo existen dos endpoints operativos (Hono):

| Método | Endpoint | Descripción |
|---|---|---|
| `GET` | `/api/health` | `200 { "status": "ok", "db": "up" }` o `503 { "status": "error", "db": "down" }` (hace `select 1`) |
| `POST` | `/api/revalidate` | Requiere header `x-revalidate-secret` = `REVALIDATE_SECRET`; revalida `/` (layout). 401 si falta o no coincide |

## 🔄 Pipeline de datos

Los resultados entran por `scripts/pipeline/` con etapas separadas: **fetch → parse (zod) → normalize → write → reconcile**.

```bash
npm run db:seed:mappings          # equipos + mappings desde db/seeds/team_mappings.json (idempotente)
npm run sync -- --mode=results    # consulta la DB primero; sin partidos recientes ni pendientes no hace requests
npm run sync -- --mode=full       # Promiedos + ESPN (verificacion) + reconciliacion de standings
npm run sync -- --mode=backfill   # carga completa de la temporada actual
TEST_DATABASE_URL=postgres://... npm run test:integration   # Postgres real, schema temporal test_<random>; sin la variable se omiten
```

- **Fuentes**: Promiedos y ESPN, ambas endpoints no oficiales. Promiedos es primaria cuando esta activa y entrega (>= 80% de partidos con equipos mapeados); si falla, ESPN actualiza partidos existentes (horario, fecha, estado, score) pero no crea (en `full`, un partido nuevo sin crear termina con exit 2). Con `SOURCE_PROMIEDOS_ENABLED=false` o si Promiedos no entrega en 3 corridas seguidas, ESPN es primaria completa (crea y reprograma). Excepcion `--espn-bootstrap` (solo `backfill`, input `bootstrap` del workflow): ESPN crea partidos aunque Promiedos siga activo, para la carga inicial. ESPN no informa la fecha: se deriva (primera fecha libre para ambos equipos, 16 fechas de 15 partidos por fase de zonas).
- **Equipos**: se resuelven solo por `source_mappings`. Un equipo sin mapping no se crea: queda en `data_quality_issues` (`unmapped_team`) y el partido se omite.
- **Escritura**: una transaccion todo-o-nada por snapshot, sin fetch adentro. Un error SQL hace ROLLBACK y deja `sync_log` en `failed`.
- **Reconciliacion**: puntos y PJ derivados de `fixtures` vs la tabla de la fuente; diferencias van a `data_quality_issues` (`standings_mismatch`) y el job sale con codigo 2.
- **Fallos de schema**: estado `schema_error`, el payload crudo se guarda en `sync-artifacts/` (ignorado por git) y los primeros issues en `sync_log.warnings`.
- **Kill switch**: `SOURCE_PROMIEDOS_ENABLED=false` (en `sync.yml` esta en `false` hasta que haya mappings de Promiedos).
- **Automatizacion**: `.github/workflows/sync.yml` (cron `results` cada 2 h, `full` diario; si falla sube el artefacto y abre/comenta un issue `data-alert`). Variables: secret `DATABASE_URL_MAIN_UNPOOLED`, `REVALIDATE_SECRET` y la variable de repo `SITE_URL` (si faltan, la revalidacion se omite).

### Politica de uso de fuentes

Hacemos: requests en serie, con `User-Agent: FutbolyticsBot/1.0 (+https://github.com/nahueroldan/futbolytics)`, timeout de 15 s, al menos 2 s entre requests al mismo host, 3 intentos con backoff solo ante error de red/5xx/429 (respetando `Retry-After` hasta 60 s), nunca reintentos ante 4xx, y pocos requests por corrida. Guardamos datos de resultados y calculamos tablas propias.

No hacemos: no enviamos `Origin`, `Referer` ni otros headers que simulen ser el sitio de la fuente, no evadimos bloqueos ni limites, no redistribuimos los payloads originales ni usamos logos o marcas de terceros. Si una fuente deja de responder sin esos headers, el pipeline falla y se reporta; no se falsifica.

Atribucion (a mostrar en el sitio): **Resultados: Promiedos y ESPN. Cálculos propios. Sin afiliación.**

## 🗄️ Migraciones

Se usa [dbmate](https://github.com/amacneil/dbmate) (devDependency) contra la conexión directa (`DATABASE_URL_UNPOOLED`):

```bash
npm run db:migrate   # aplicar migraciones pendientes
npm run db:status    # ver estado
npm run db:new nombre_de_la_migracion
```

Las migraciones viven en `db/migrations` (formato `-- migrate:up` / `-- migrate:down`). El baseline `20261125000000_baseline.sql` reemplaza al historial de Supabase, conservado en `db/legacy-supabase-migrations/` solo como referencia.

## 🚢 CI/CD y deploy

- **Deploy**: integración Git de Vercel (previews por PR, producción desde `main`). No hay workflow de deploy en GitHub Actions.
- **CI** (`.github/workflows/ci.yml`): Typecheck, Lint (`biome ci`), Tests (Vitest), Build (sin variables de DB), Database Migration (dbmate sobre un Postgres 17 vacío, sin secrets) y, solo en push a `develop`/`main`, Migrate Neon (aplica las migraciones en la rama Neon correspondiente).
- **Secrets de GitHub requeridos**: `DATABASE_URL_DEVELOP_UNPOOLED`, `DATABASE_URL_MAIN_UNPOOLED`, `REVALIDATE_SECRET`.
- **Env de Vercel requeridas**: `DATABASE_URL` por entorno (Production = Neon branch `main`, Preview = Neon branch `develop`) y `REVALIDATE_SECRET`.
- **Migraciones a `main`**: patrón expand/contract; deben ser compatibles hacia atrás porque el deploy anterior sigue sirviendo con el schema ya migrado.

## 🏗️ Arquitectura

```
Usuario → next-intl middleware (locale) → Next.js (SSR / RSC) → pg → Neon (PostgreSQL)

POST /api/revalidate (x-revalidate-secret) → revalidatePath('/', 'layout')
```

## 🗺️ Roadmap

| Milestone | Estado | Descripción |
|---|---|---|
| **M1: Base** | ✅ Completado | Next.js 15 App Router + i18n (es/en) |
| **M2: Data Layer** | ✅ Completado | Schema en Neon + migraciones con dbmate |
| **M3: Live Scores** | 🚧 Pendiente | Integración API externa + actualización de datos |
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
