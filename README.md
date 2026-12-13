# Futbolytics Argentina

Analytics de la Liga Profesional de Fútbol argentina: tablas de posiciones, fixture, páginas de equipos y comparaciones cara a cara (H2H). Los promedios (descenso) están en construcción. Disponible en español e inglés.

## Estado

| Sección | Ruta | Estado |
|---|---|---|
| Inicio | `/[locale]` | Disponible |
| Tablas | `/[locale]/tablas` | Disponible |
| Fixture | `/[locale]/fixture` | Disponible |
| Equipos y H2H | `/[locale]/equipos`, `/[locale]/equipos/[slug]`, `/[locale]/equipos/[slug]/vs/[rival]` | Disponible |
| Promedios | `/[locale]/promedios` | En construcción |

## Stack

- [Next.js 15](https://nextjs.org/) (App Router, Server Components) y React 19, con TypeScript estricto.
- [Tailwind CSS 4](https://tailwindcss.com/) para estilos.
- [next-intl](https://next-intl.dev/) para i18n (`es`, `en`; prefijo de idioma siempre presente, por defecto `es`).
- [Neon](https://neon.tech/) (Postgres serverless) con el driver `pg`. Las páginas consultan la base directamente desde el servidor.
- [dbmate](https://github.com/amacneil/dbmate) para migraciones SQL.
- [Hono](https://hono.dev/) solo para dos endpoints operativos (`/api/health` y `/api/revalidate`); no hay API pública de datos.
- [Zod](https://zod.dev/) para validar las respuestas de las fuentes.
- [Vercel](https://vercel.com/) para hosting, con integración Git.
- GitHub Actions para CI y para la sincronización de datos.
- Vitest (unit e integración), Playwright (E2E, aún sin tests), Biome (lint y formato), Husky y lint-staged.

## Correr en local

Requisitos: Node.js 22 (el CI usa 22), npm y una base Postgres de Neon (o cualquier Postgres).

```bash
npm ci
cp .env.example .env.local   # completar las variables de abajo
npm run db:migrate           # aplica db/migrations usando DATABASE_URL_UNPOOLED
npm run db:seed              # carga fases/equipos y mappings de fuentes
npm run sync -- --mode=backfill   # carga los partidos de la temporada actual
npm run dev                  # http://localhost:3000
```

Variables de entorno (`.env.local`, no se versiona):

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión pooled de Neon; la usa la app en runtime. |
| `DATABASE_URL_UNPOOLED` | Conexión directa; la usan migraciones, seeds y sync. |
| `REVALIDATE_SECRET` | Valor esperado en el header `x-revalidate-secret` de `POST /api/revalidate`. |
| `SITE_URL` (opcional) | URL pública del sitio. Si existe, se define `metadataBase`, se publica `/sitemap.xml` y `robots.txt` lo declara. |
| `TEST_DATABASE_URL` (opcional) | Postgres de pruebas para `npm run test:integration`. |

### Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` / `build` / `start` | Servidor de desarrollo (Turbopack), build y servidor de producción. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npx biome ci .` | Lint y formato (lo mismo que corre el CI). |
| `npm run test` | Tests unitarios (Vitest). |
| `npm run test:integration` | Tests contra Postgres real; requiere `TEST_DATABASE_URL`, usa un schema temporal. |
| `npm run test:e2e` | Playwright (todavía no hay tests). |
| `npm run db:migrate` / `db:status` / `db:new <nombre>` | Migraciones con dbmate. |
| `npm run db:seed` / `db:seed:mappings` | Seeds. |
| `npm run sync -- --mode=results\|full\|backfill` | Pipeline de datos. |

## Estructura

```
app/
  [locale]/           Páginas (inicio, tablas, fixture, equipos, H2H, promedios)
  api/[[...route]]/   Handler de Hono para /api/*
  robots.ts           robots.txt
  sitemap.ts          sitemap.xml (solo si existe SITE_URL)
api/index.ts          App Hono: GET /api/health, POST /api/revalidate
components/           Componentes de UI (tablas, fixture, badges de equipo, header, footer, etc.)
db/
  migrations/         Migraciones dbmate (fuente de verdad del schema)
  seeds/              Fases de la liga y mappings de equipos por fuente
  legacy-supabase-migrations/   Historial previo, solo referencia
i18n/                 Configuración de next-intl (request)
lib/
  data/               Consultas a la base (standings, fixtures, equipos, temporada, sync)
  analytics/          Cálculos puros (partidos, reglas de la liga)
  db.ts               Pool de pg y helper de queries
  i18n.ts, format.ts, labels.ts, utils.ts
messages/             Traducciones es.json y en.json
scripts/
  pipeline/           Sync de datos (fuentes, escritura, reconciliación)
  seed.ts, seed-mappings.ts
tests/                unit, integration, e2e y fixtures de fuentes
```

## CI/CD

- **Deploy**: integración Git de Vercel (previews por PR, producción desde `main`). No hay workflow de deploy en GitHub Actions.
- **CI** (`.github/workflows/ci.yml`): Typecheck, Lint (`biome ci`), Tests (Vitest), Build (sin variables de DB), Database Migration (dbmate sobre un Postgres 17 vacío, más tests de integración) y Migrate Neon en los push a las ramas configuradas.
- **Sync** (`.github/workflows/sync.yml`): cron `results` cada 2 horas y `full` diario; también manual (`workflow_dispatch`). Si falla, sube el payload como artefacto y abre o comenta un issue `data-alert`.
- Las migraciones que llegan a producción siguen el patrón expand/contract: el deploy anterior sigue sirviendo con el schema ya migrado, así que deben ser compatibles hacia atrás.

### Flujo de trabajo

GitHub Flow: `main` es la única rama larga. Se trabaja en ramas `feature/`, `fix/`, `test/`, `chore/` o `docs/` que salen de `main` y vuelven por PR, con commits en [Conventional Commits](https://www.conventionalcommits.org/). El merge se hace con el CI en verde. `develop` es solo un playground para probar migraciones y previews contra el branch de Neon `develop` (ver `AGENTS.md`).

## Pipeline de datos

`scripts/pipeline/` separa las etapas fetch, parse (zod), normalize, write y reconcile.

```bash
npm run sync -- --mode=results    # consulta la DB primero; sin partidos recientes ni pendientes no hace requests
npm run sync -- --mode=full       # fuente primaria + verificación con la secundaria + reconciliación de standings
npm run sync -- --mode=backfill   # carga completa de la temporada actual
```

- **Fuentes**: Promiedos y ESPN (endpoints no oficiales). Promiedos es primaria cuando está activa y entrega; si no, ESPN actualiza partidos existentes. Con `SOURCE_PROMIEDOS_ENABLED=false` (el valor actual en `sync.yml`), ESPN es primaria.
- **Equipos**: se resuelven solo por `source_mappings`. Un equipo sin mapping no se crea: queda en `data_quality_issues` y el partido se omite.
- **Escritura**: una transacción todo-o-nada por snapshot; un error SQL hace ROLLBACK y deja `sync_log` en `failed`.
- **Reconciliación**: puntos y partidos jugados derivados de `fixtures` contra la tabla de la fuente; las diferencias van a `data_quality_issues` y el job termina con código 2.
- **Fallos de schema**: el payload crudo se guarda en `sync-artifacts/` (ignorado por git).
- Al terminar con cambios, el sync llama a `POST /api/revalidate` si existen `SITE_URL` y `REVALIDATE_SECRET`.

## Política de fuentes y atribución

Hacemos: requests en serie, con `User-Agent: FutbolyticsBot/1.0 (+https://github.com/nahueroldan/futbolytics)`, timeout de 15 s, al menos 2 s entre requests al mismo host, 3 intentos con backoff solo ante error de red, 5xx o 429 (respetando `Retry-After` hasta 60 s), nunca reintentos ante 4xx y pocos requests por corrida. Guardamos datos de resultados y calculamos tablas propias.

No hacemos: no enviamos `Origin`, `Referer` ni otros headers que simulen ser el sitio de la fuente, no evadimos bloqueos ni límites, no redistribuimos los payloads originales ni usamos logos o marcas de terceros, salvo los escudos de los clubes descriptos en [Escudos](#escudos). Si una fuente deja de responder sin esos headers, el pipeline falla y se reporta; no se falsifica.

El pie del sitio muestra solo la hora de los datos ("Datos al ...", del último sync exitoso) y el copyright "© año Futbolytics · nahuroldan.dev". La atribución de fuentes, el aviso de no afiliación y el enlace de contacto fueron retirados del footer por decisión del dueño. Futbolytics Argentina no está afiliado a la Liga Profesional de Fútbol, la AFA ni a los clubes.

## Licencia

El código es **source-available**, no open source: se publica bajo la [PolyForm Noncommercial License 1.0.0](LICENSE.md) (texto oficial, sin cambios). Podés leerlo, estudiarlo y usarlo para fines **no comerciales** (personales, educativos, de investigación y similares) según esa licencia. **Cualquier uso comercial** (venderlo, ofrecerlo como servicio, monetizar un sitio derivado, publicidad, afiliados, etc.) requiere un acuerdo aparte con el titular: abrí un issue en https://github.com/nahueroldan/futbolytics/issues para pedirlo. Los avisos obligatorios están en [NOTICE](NOTICE).

La licencia cubre solo el código de este repositorio. **No cubre** los escudos, nombres y marcas de los clubes y las competencias, ni los datos de las fuentes (ESPN, Promiedos, etc.), que pertenecen a sus titulares (ver [Escudos](#escudos) y [Política de fuentes](#política-de-fuentes-y-atribución)).

## Escudos

- **Procedencia** (por club en `db/seeds/crest_sources.json`: campos `source`, `date` y, si hay respaldo, `note`): 29 de los 30 escudos salen del CDN de ESPN, el PNG de 500x500 con transparencia de cada club por su `espnId` (`https://a.espncdn.com/i/teamlogos/soccer/500/<espnId>.png`), descargados el 2026-11-26 con el `robots.txt` de `a.espncdn.com` respetado, de a una request y con pausa de 2 s. Cada id se verificó a ojo contra su club (homónimos incluidos) con una hoja de contactos. Central Córdoba (SdE) sale del SVG vectorial de Wikimedia Commons (`Central_Cordoba_SdE_crest_(2025).svg`, dominio público, marca del club) rasterizado a 1024 px, porque el PNG de ESPN mide 362 px y el de ligaprofesional.ar 142 px. Los escudos anteriores salían de https://www.ligaprofesional.ar/ (142 px, borrosos en tarjetas grandes). **Aviso**: el CDN de ESPN no publica términos de uso ni garantiza una URL estable; si cambia o desaparece, usar el respaldo (ligaprofesional.ar si mide >= 400 px, o un SVG real de Commons) y documentarlo en `note`.
- **Propiedad y uso**: los escudos son propiedad de sus clubes. Los usamos solo para identificar a los equipos en un sitio no comercial, sin afiliación con los clubes, la Liga ni la AFA.
- **Archivos**: dos tamaños por club, recortados al contenido, centrados, con un margen transparente fijo (3 %) y transparencia: `public/crests/<slug>.webp` (<= 128 px, webp lossless; tablas, filas, chips; `getCrestSrc(slug)`) y `public/crests/hd/<slug>.webp` (<= 400 px; tarjetas grandes y todo escudo mostrado a >= 80 px de alto; `getCrestHdSrc(slug)`; lossless, o calidad 92 si superaría 40 KB). `TeamBadge` elige el HD solo cuando se renderiza a >= 80 px. Los originales no se versionan. Los colores de cada escudo (`lib/teams/colors.json`, leídos con `getTeamColors(slug)`) se calculan de los HD.
- **Regenerar**: `CRESTS_SRC_DIR=<carpeta fuera del repo> npm run crests:build` (descarga con User-Agent `FutbolyticsBot/1.0 (+https://github.com/nahueroldan/futbolytics)`, baja y respeta `robots.txt` antes de pedir imágenes, de a una, >= 2 s entre requests, se detiene ante 403/429 o respuesta vacía sin evadir nada; usa los originales ya descargados de `CRESTS_SRC_DIR`; admite `-- --only slug,slug`; avisa los que midan < 400 px) y luego `npm run crests:colors` (lee los HD; los ajustes manuales están en `OVERRIDES` de `scripts/crests/extract-colors.ts`). `sharp` es devDependency solo para estos scripts.
- **Baja**: si un club quiere que retiremos su escudo, que abra un issue en https://github.com/nahueroldan/futbolytics/issues. Lo eliminamos de `public/crests/` y de `db/seeds/crest_sources.json` (el componente cae al escudo genérico con iniciales) y regeneramos `lib/teams/colors.json`.
