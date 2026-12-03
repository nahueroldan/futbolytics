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

- Next.js 15 App Router con next-intl (`es`, `en`, prefijo siempre presente). Rutas en `app/[locale]/`: inicio, `tablas/[[...view]]`, `fixture/[[...sel]]`, `equipos`, `equipos/[slug]`, `equipos/[slug]/vs/[rival]` y `promedios` (en construcción). También `app/robots.ts` y `app/sitemap.ts` (el sitemap, `metadataBase` y la línea `sitemap` de robots solo se emiten si existe `SITE_URL`; no hay dominio inventado).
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
- Workflow: `.github/workflows/sync.yml`. El footer del sitio ya no lleva atribución de fuentes, aviso de no afiliación ni contacto (retirados por decisión del dueño): solo "Datos al ..." (último sync exitoso, `getLastSuccessfulSync` en `components/site-footer.tsx`) y "© año Futbolytics · nahuroldan.dev".

## Escudos

- Procedencia: 29 de 30 del CDN de ESPN (PNG 500x500 con transparencia, `https://a.espncdn.com/i/teamlogos/soccer/500/<espnId>.png`), descargados el 2026-11-26 con `robots.txt` respetado; Central Córdoba (SdE) del SVG real de Wikimedia Commons (`Central_Cordoba_SdE_crest_(2025).svg`) porque su PNG de ESPN mide 362 px. Cada id fue verificado a ojo contra su club. Detalle por club (`source`, `date`, `note`) en `db/seeds/crest_sources.json`, mapeo manual (nunca por substring). El CDN de ESPN no tiene términos publicados ni URL estable: si cambia, usar el respaldo (ligaprofesional.ar si mide >= 400 px, o un SVG real de Commons, sin `<image>` base64) y anotarlo en `note`. Antes eran de ligaprofesional.ar (142 px, borrosos).
- Los escudos son propiedad de sus clubes; se usan solo para identificar equipos en un sitio no comercial. No los uses en otro contexto ni los edites.
- Regenerar: `CRESTS_SRC_DIR=<fuera del repo> npm run crests:build` (cortesía: User-Agent `FutbolyticsBot/1.0`, `robots.txt` primero, >= 2 s entre requests por host, sin reintentos ante 403/429; avisa los originales < 400 px) y `npm run crests:colors` (lee los HD; overrides manuales documentados en `scripts/crests/extract-colors.ts`). Salidas: `public/crests/<slug>.webp` (<= 128 px) y `public/crests/hd/<slug>.webp` (<= 400 px), recortadas al contenido con margen fijo. `sharp` es devDependency solo para estos scripts.
- Código: `components/team-badge.tsx` (requiere `slug`; sin archivo cae al escudo de iniciales; usa el HD automáticamente desde 80 px de alto), `lib/teams/` (`getTeamColors(slug)`, `getCrestSrc(slug)` chico, `getCrestHdSrc(slug)` HD, funciones puras en `color-utils.ts`). Las tarjetas grandes (cartas de equipo, banners del inicio, versus) usan el HD.
- Baja: el contacto son los issues del repo (el footer ya no enlaza al repositorio). Para retirar un escudo: borrar `public/crests/<slug>.webp`, `public/crests/hd/<slug>.webp` y su entrada en `crest_sources.json`, correr `npm run crests:colors`.

## Competencias y paises

- `lib/competitions.ts` (puro, tipado): catalogo de paises y competencias (hoy `AR` y `liga-profesional`), `getDefaultCountry({ acceptLanguage, ipCountry })` (region del Accept-Language, luego `x-vercel-ip-country`, y AR si el pais no tiene competencias o no se detecta), `getCompetition(country, slug)` y la serializacion de la cookie. Tests en `tests/unit/lib/competitions.test.ts`.
- Eleccion del usuario: cookie `fb_comp` (`AR.liga-profesional`, SameSite=Lax, 1 año, sin datos personales) y `localStorage` (`futbolytics:competition`) como respaldo, ambos con try/catch. `middleware.ts` solo la crea la primera vez (navegaciones de documento sin cookie) y no toca el cache de las paginas ISR. `components/competition-provider.tsx` expone la seleccion; el HTML estatico y la primera hidratacion usan la competencia por defecto y el cliente solo cambia si la guardada difiere.
- Menu flotante de ajustes: `components/settings-menu.tsx` (FAB abajo a la derecha; popover en desktop y bottom sheet en movil; Tema, Idioma, Pais, Competencia). Logica pura en `lib/ui/settings-menu.ts`. Se oculta al bajar el scroll y reaparece al subir.
- Logo de la Liga Profesional: `public/competitions/ar-liga-profesional.webp`, bajado del sitio oficial (https://www.ligaprofesional.ar/, emblema LPF de la cabecera) el 2026-11-25 con `robots.txt` respetado. Fuente en `db/seeds/competition_sources.json`; se regenera con `npm run competitions:logos` (mismas reglas de cortesia que los escudos). Es marca de la liga: se usa solo para identificar la competencia en un sitio no comercial; no la edites ni la uses en otro contexto. Baja: issues del repo.
- PENDIENTE para la segunda competencia (no hecho a proposito): hoy las URLs y `lib/data` asumen una sola competencia. Habra que scopear las rutas a `/[locale]/[competencia]/...` (mover `app/[locale]/*` bajo `app/[locale]/[competencia]/`, validar el slug con `getCompetition` y 404 si no existe, `generateStaticParams` por competencia), filtrar `lib/data` por competencia (torneo/temporada), agregar `competition` a los mapeos y a la tabla de torneos, hacer que `nav-links`, `Link` y el sitemap incluyan el slug, redirigir las URLs actuales al slug de la Liga Profesional, y que el selector de competencia navegue en vez de solo cambiar el estado.

## Diseño y GUI

- Tipografía (`next/font/google` en `app/[locale]/layout.tsx`, autohospedadas en build con métricas de fallback ajustadas; todas con preload porque el inicio las usa):
  - Archivo (variable, ejes `wght` y `wdth`, `--font-archivo`): fuente base de texto y UI (400-700: nav, párrafos, botones, pills, tablas). Es `--font-sans` y `--font-display` de Tailwind.
  - Anton (`--font-anton`): títulos de página (`.t-hero`, `.t-page`) y números grandes (`.t-stat`, `.t-kpi`, marcador de `ResultCard`, número del banner), en mayúsculas con tracking de -0.02 a -0.04em. Es angosta y baja: ningún título baja de 1.25rem.
  - Archivo expandido ultra pesado (`.display`: `font-stretch: 120%`, peso 800; `.font-card-name`: 125% y 900): h2/h3/h4 y nombres de club destacados (placas, banners, VS).
  - JetBrains Mono (`--font-mono-stats`, `--font-mono` en Tailwind): `.num` (cifras de tablas, fechas y horas, `tnum`), `.eyebrow`, `.font-card-mono` (etiquetas chicas y estadísticas).
  - Escala fluida con `clamp` en `.t-*` (`globals.css`). No hay Montserrat. El logo y el pie no cambian.
- Encabezados: las páginas de tablas, fixture, llaves, estadísticas y la lista de equipos no llevan tarjeta informativa; conservan un `<h1 className="sr-only">`. `components/page-header.tsx` solo lo usan la ficha de equipo, H2H y las secciones en construcción. No hay "Datos al ..." en las páginas: va en el footer.
- Paleta y capas: tokens en `app/globals.css` (`paper` < `surface` < `raised`, verde `pitch*`, dorado `gold`/`accent`). Todo par de color nuevo se agrega a `PAIRS` en `lib/contrast.ts` y se verifica con `npx tsx scripts/contrast.ts` (y el test de contraste).
- Logos: los originales NO están en el repo (`logo-large.png`, blanco sobre transparente; `logo-ball.png` es una esfera con halo y `logo-short.png` trae marca de agua de un generador de IA: no usar ninguno de los dos). `npx tsx scripts/build-logos.ts` (con `LOGOS_SRC_DIR` apuntando a la carpeta con `logo-large.png`) genera `public/logos/futbolytics-logo.webp`, `futbolytics-ball.webp`, `public/og/futbolytics-og.png`, `app/icon.png` y `app/apple-icon.png` con `sharp`. La pelota sale recortada de `logo-large.png`.
- `components/icon-button.tsx` + `components/tooltip.tsx` (sin dependencias; geometría pura en `lib/ui/tooltip.ts`): botón de acción 44x44 con `label` obligatorio (aria-label + tooltip, hover y foco, Escape, sin overflow). Los componentes de servidor solo pueden pasar `glyph` (no funciones de icono).
  - Pasaron a ícono: Hoy, día anterior/siguiente, Quitar de favoritos, estrella de favorito (equipos y ficha), abrir/cerrar menú, tema y cambio de idioma (ahora dentro del menu flotante de ajustes, glifo ES/EN), filtros Todos/Próximos/Finalizados (lista/reloj/check con contador).
  - Siguen como texto: enlaces del menú principal, pestañas y pills (Apertura/Clausura, Zona A/B, fase, fecha, vistas): son navegación. Los encabezados de columna ordenables de Estadísticas (`sort-btn`) mantienen su texto porque son el rótulo de la columna; los grupos colapsables (`<summary>`) son títulos de sección con contador.
- Lenguaje de tarjetas (equipos, versus, banners): marco oscuro fino (4px `#0d0d0d`), radio sutil (12px), fondo plano con las bandas del club (`patternPaint` de `lib/ui/pattern-paint.ts`, `accentOnPlate` para el acento), escudo HD en 2D (sin sombra ni contorno) y placa inferior `#1a1a1a` con pestaña redondeada y muesca; todo el texto va sobre la placa en claro (AA), nunca sobre el color del club.
- `components/team-card.tsx` + `teams-grid.tsx` (/equipos): carta 3:4 que gira en Y. El frente lleva escudo y estadísticas; el dorso, el escudo en gris repetido en un mosaico SVG `<pattern>` espaciado (ficha 28,5 / escudo 17 unidades, ~16 visibles, `grayscale`, opacidad .5) sobre los colores planos del club.
- Teclado en /equipos: el carrusel es una región (`aria-roledescription` carrusel, `aria-label`) y cada carta (`li`) lleva `aria-label` "n de total: club". Tab recorre carta por carta (girar, Ver ficha, favorito) sin trampas; ←/→ y Home/End mueven el foco y centran la carta; Enter/Espacio giran; Escape devuelve al frente; al girar el foco pasa a la cara visible (la otra queda `inert` y `aria-hidden`). Un `aria-live="polite"` oculto anuncia "Carta n de total: club, de frente/dorso" (con un retraso de 250 ms y solo tras interactuar). Los controles de orden son `aria-pressed` y las flechas tienen nombre ("Carta anterior/siguiente"). Tests en `tests/e2e/equipos.spec.ts` (bloque "solo teclado") y axe en `axe.spec.ts`.
- `components/versus-zone.tsx` (próximos, resultados y cara a cara): cada mitad pinta el patrón de su club con corte diagonal "/" e insignia "VS" (en resultados, el marcador en Anton). `MatchCard` pone el marco y la placa (fase en la pestaña, día y hora en mono); con `framed` (resultados y cara a cara) la zona lleva su marco y una placa con los dos nombres. El nombre accesible de cada escudo es el nombre del club (el nombre visible de la placa va `aria-hidden`).
- Banners del inicio (`components/banner-card.tsx`, `champion-card.tsx`, `leader-card.tsx`): campeón de liga (solo si `leagueChampion` devuelve campeón; trofeo) o, sin campeón, líder de la tabla anual (estrella), más los líderes de zona. Todos miden lo mismo de alto (los `li` de `.bnr` se estiran; el campeón es un poco más ancho). El título (h3) va en la pestaña (frase en Anton en el principal, etiqueta mono en los líderes) y el escudo enlaza a la ficha. El campeón suma halo y flotación del escudo (`transform`/`opacity`) con `components/play-when-visible.tsx` (una IntersectionObserver escribe `data-paused`); con `prefers-reduced-motion: reduce` queda estático. No hay confeti ni estrellas de fondo. `marginOverSecond` está en `lib/analytics/champion.ts`.
- Tablas (`components/data-table.tsx`, `scroll-frame.tsx`, `standings-table.tsx`, `stats-table.tsx`): el contenedor `.tbl` lleva el marco de carta (4px `--frame` `#0d0d0d`, radio 12px, aro `--frame-ring` para que se vea en oscuro). La cabecera es una placa `--plate` (`#1a1a1a`) con etiquetas en JetBrains Mono mayusculas y filete dorado; la leyenda va en una placa al pie (`footer` de `DataTable`, clase `.tbl-legend`: terminos en mono dorado). Cada fila lleva una barra de 4px con los colores del club (`rowPaint` + `barPaint` de `lib/ui/pattern-paint.ts`, variable `--row-paint`) y el escudo. Clasificados (verde) y top 5 de estadisticas (dorado) se marcan con el casillero de posicion relleno (`.pos-chip`, columna con `chip: true`), la linea de corte con etiqueta y texto para lectores: nunca solo color. El favorito: fondo dorado suave, filetes `--fav` y estrella. Los nombres admiten 2 lineas (`.team-name`), no se truncan. `ScrollFrame` es la region con scroll horizontal (`tabIndex`, `aria-label`) y escribe `data-end` para la sombra del borde derecho. El `thead` no es sticky respecto de la pagina: un ancestro con `overflow-x` crea el contenedor de scroll, asi que solo se pega dentro del marco. Las pills (`.pill-link`) son etiquetas mono sobre radio 12px; la activa es placa oscura con borde dorado.
- Llaves (`components/bracket-tie.tsx`, `bracket.tsx`, `home-bracket.tsx`): cada cruce es un `BracketTie` (`.tie`): marco oscuro, placa con fecha en mono, una barra por club (`barPaint`), escudo 2D y marcador en Anton. El que avanza lleva tilde y la palabra "Avanzo" (o trofeo y "Campeon" en la final) sobre fondo verde sutil; el eliminado va gris y tachado. Sin partido: "A confirmar" con borde punteado `--line-strong`. Los conectores usan `--br-line` (`--line-strong`) y solo donde la conexion es cierta; el campeon cierra el cuadro con `BannerCard` (variante hero, `points`/`unit`/`detail` opcionales, sin confeti). La home reutiliza `BracketTie`. Los pares de color sobre la placa estan en `PAIRS` (`lib/contrast.ts`).
- Movimiento: solo `transform` y `opacity` (entrada `rise`, `stagger`, filas con fade, elevación con sombra en pseudo-elemento que cambia opacity, crossfade de tema con View Transitions); sin `will-change`. Con `prefers-reduced-motion: reduce` se anulan animaciones y transiciones.
