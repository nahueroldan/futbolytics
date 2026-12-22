/**
 * Paises y competencias: la Liga Profesional Argentina y la Copa Libertadores
 * (ver AGENTS.md, "Competencias y paises"). Todo aca es puro: se usa en el
 * middleware, en componentes cliente y en tests.
 */

/**
 * Ambito del selector de Ajustes: un pais (ISO 3166-1 alfa-2) o `CONMEBOL`, la
 * entrada "internacional" de las copas sudamericanas (no es un pais: la deteccion
 * por idioma/IP solo mira codigos de 2 letras y nunca la elige por defecto).
 */
export type CountryCode = "AR" | "CONMEBOL";

export type Country = {
	code: CountryCode;
	name: { es: string; en: string };
};

/** Secciones de la app que una competencia puede habilitar. */
export type CompetitionSection =
	| "tablas"
	| "fixture"
	| "llaves"
	| "promedios"
	| "equipos";

export type CompetitionStatus = "live" | "preview";

/**
 * Formato: `league` = torneos con zonas, tabla anual y playoffs (Apertura/Clausura
 * de la LPF); `cup` = fase de grupos y eliminatorias (Copa Libertadores) o eliminacion directa pura (Copa Argentina);
 * `division` = liga de zonas con reducido (sin Apertura/Clausura, tabla anual,
 * promedios ni descenso; el ganador del reducido asciende).
 */
export type CompetitionFormat = "league" | "cup" | "division";

/**
 * Tipo de competencia para agrupar en Ajustes (valor explicito, no inferido del
 * formato): `leagues` = ligas y divisiones; `cups` = copas y supercopas.
 */
export type CompetitionGroup = "leagues" | "cups";

export type Competition = {
	slug: string;
	country: CountryCode;
	/** Ambito: pais o confederacion en minusculas ("ar"); primer segmento de la clave. */
	scope: string;
	/** Slug de la liga en la tabla `leagues`. */
	leagueSlug: string;
	/** Zona horaria IANA con la que se muestran y agrupan los partidos. */
	timeZone: string;
	timeZoneLabel: { es: string; en: string };
	status: CompetitionStatus;
	format: CompetitionFormat;
	/** Grupo en el selector de Ajustes (`Ligas` / `Copas`); sin el campo, queda sin encabezado. */
	group?: CompetitionGroup;
	/** Solo `cup`: clasificados por grupo a las eliminatorias (reglamento). */
	groupQualifiers?: number;
	/**
	 * Fases (`season_phases.slug`) que forman el cuadro de llaves. Sin el campo:
	 * `["eliminatorias", "final"]` (`DEFAULT_BRACKET_PHASES`).
	 */
	bracketPhases?: string[];
	/**
	 * Desplazamiento por fase (slug) que se suma a la ronda guardada para obtener
	 * la etapa del cuadro (p. ej. `{ final: 3 }` lleva la final a la ronda 4).
	 */
	stageOffsets?: Record<string, number>;
	sections: readonly CompetitionSection[];
	name: { es: string; en: string };
	/** Nombre corto para etiquetas ("Campeon Libertadores 2026"); sin el, se usa `name`. */
	shortName?: { es: string; en: string };
	/** Logo en /public (el de fondos claros); `logoWidth`/`logoHeight` evitan layout shift. */
	logo: string;
	logoWidth: number;
	logoHeight: number;
	/**
	 * Variante para fondos oscuros (opcional): si la tiene, el encabezado la pone
	 * sobre una placa oscura y el titulo de pagina alterna con el tema.
	 */
	logoDark?: { src: string; width: number; height: number };
};

/**
 * Formatos que usan las vistas de copa (una sola tabla por grupo/zona, un solo
 * cuadro, sin Apertura/Clausura ni anual): `cup` y `division`.
 */
export function usesCupLayout(c: Pick<Competition, "format">): boolean {
	return c.format !== "league";
}

export type Selection = { country: CountryCode; competition: string };

export const COUNTRIES: readonly Country[] = [
	{ code: "AR", name: { es: "Argentina", en: "Argentina" } },
	{ code: "CONMEBOL", name: { es: "CONMEBOL", en: "CONMEBOL" } },
];

export const COMPETITIONS: readonly Competition[] = [
	{
		slug: "liga-profesional",
		country: "AR",
		scope: "ar",
		leagueSlug: "liga-profesional",
		timeZone: "America/Argentina/Buenos_Aires",
		timeZoneLabel: { es: "hora de Argentina", en: "Argentina time" },
		status: "live",
		format: "league",
		group: "leagues",
		sections: ["tablas", "fixture", "llaves", "promedios", "equipos"],
		name: { es: "Liga Profesional", en: "Liga Profesional" },
		logo: "/competitions/ar-liga-profesional.webp",
		logoWidth: 94,
		logoHeight: 160,
	},
	{
		slug: "libertadores",
		country: "CONMEBOL",
		scope: "conmebol",
		leagueSlug: "conmebol-libertadores",
		// Decision por defecto (a confirmar con el dueño): hora de Argentina, como la LPF.
		timeZone: "America/Argentina/Buenos_Aires",
		timeZoneLabel: { es: "hora de Argentina", en: "Argentina time" },
		status: "live",
		format: "cup",
		group: "cups",
		// 8 grupos de 4: pasan los 2 primeros a octavos de final.
		groupQualifiers: 2,
		// Sin promedios (no hay descenso).
		sections: ["tablas", "fixture", "llaves", "equipos"],
		name: { es: "Copa Libertadores", en: "Copa Libertadores" },
		shortName: { es: "Libertadores", en: "Libertadores" },
		// Logo que sirve ESPN para la liga (id 58): default (texto oscuro) y dark (texto blanco).
		logo: "/competitions/conmebol-libertadores.webp",
		logoWidth: 174,
		logoHeight: 160,
		logoDark: {
			src: "/competitions/conmebol-libertadores-dark.webp",
			width: 204,
			height: 160,
		},
	},
	{
		slug: "primera-nacional",
		country: "AR",
		scope: "ar",
		leagueSlug: "ar-primera-nacional",
		timeZone: "America/Argentina/Buenos_Aires",
		timeZoneLabel: { es: "hora de Argentina", en: "Argentina time" },
		status: "live",
		format: "division",
		group: "leagues",
		// Torneo Reducido (fase `reducido`, rondas 1-4 = octavos ... final del reducido);
		// la final por el campeonato (fase `final`) se ve en el fixture.
		bracketPhases: ["reducido"],
		stageOffsets: { reducido: 0 },
		// Sin promedios (no hay descenso en el catalogo).
		sections: ["tablas", "fixture", "llaves", "equipos"],
		name: { es: "Primera Nacional", en: "Primera Nacional" },
		shortName: { es: "Primera Nacional", en: "Primera Nacional" },
		logo: "/competitions/ar-primera-nacional.webp",
		logoWidth: 127,
		logoHeight: 160,
	},
	{
		slug: "primera-b",
		country: "AR",
		scope: "ar",
		leagueSlug: "ar-primera-b",
		timeZone: "America/Argentina/Buenos_Aires",
		timeZoneLabel: { es: "hora de Argentina", en: "Argentina time" },
		status: "live",
		format: "division",
		group: "leagues",
		// Playoffs de ascenso (fase `ascenso`, rondas 1-3 = cuartos, semifinales y final,
		// ida y vuelta): +1 los lleva a las rondas 2-4 del cuadro y las vacias se recortan.
		bracketPhases: ["ascenso"],
		stageOffsets: { ascenso: 1 },
		sections: ["tablas", "fixture", "llaves", "equipos"],
		name: { es: "Primera B", en: "Primera B" },
		shortName: { es: "Primera B", en: "Primera B" },
		logo: "/competitions/ar-primera-b.webp",
		logoWidth: 127,
		logoHeight: 160,
	},
	{
		slug: "copa-argentina",
		country: "AR",
		scope: "ar",
		leagueSlug: "ar-copa-argentina",
		timeZone: "America/Argentina/Buenos_Aires",
		timeZoneLabel: { es: "hora de Argentina", en: "Argentina time" },
		status: "live",
		format: "cup",
		group: "cups",
		// 6 rondas a partido unico en la fase `eliminatorias` (1 = 64avos ... 6 = final):
		// el cuadro muestra de octavos (ronda 3) a la final; las anteriores van al fixture.
		bracketPhases: ["eliminatorias"],
		stageOffsets: { eliminatorias: -2 },
		// Eliminacion directa sin grupos ni tablas ni promedios.
		sections: ["fixture", "llaves", "equipos"],
		name: { es: "Copa Argentina", en: "Copa Argentina" },
		shortName: { es: "Copa Argentina", en: "Copa Argentina" },
		logo: "/competitions/ar-copa-argentina.webp",
		logoWidth: 336,
		logoHeight: 160,
		logoDark: {
			src: "/competitions/ar-copa-argentina-dark.webp",
			width: 336,
			height: 160,
		},
	},
	{
		slug: "supercopa-argentina",
		country: "AR",
		scope: "ar",
		leagueSlug: "ar-supercopa-argentina",
		timeZone: "America/Argentina/Buenos_Aires",
		timeZoneLabel: { es: "hora de Argentina", en: "Argentina time" },
		status: "live",
		format: "cup",
		group: "cups",
		// Un solo partido (fase `final`, ronda 1) que va a la ronda 4 del cuadro.
		bracketPhases: ["final"],
		stageOffsets: { final: 3 },
		// Eliminacion directa sin grupos ni tablas ni promedios.
		sections: ["fixture", "llaves", "equipos"],
		name: { es: "Supercopa Argentina", en: "Argentine Supercopa" },
		shortName: { es: "Supercopa Argentina", en: "Argentine Supercopa" },
		logo: "/competitions/ar-supercopa-argentina.webp",
		logoWidth: 118,
		logoHeight: 160,
		logoDark: {
			src: "/competitions/ar-supercopa-argentina-dark.webp",
			width: 118,
			height: 160,
		},
	},
	{
		slug: "trofeo-de-campeones",
		country: "AR",
		scope: "ar",
		leagueSlug: "ar-trofeo-de-campeones",
		timeZone: "America/Argentina/Buenos_Aires",
		timeZoneLabel: { es: "hora de Argentina", en: "Argentina time" },
		status: "live",
		format: "cup",
		group: "cups",
		// Un solo partido (fase `final`, ronda 1) que va a la ronda 4 del cuadro.
		bracketPhases: ["final"],
		stageOffsets: { final: 3 },
		// Eliminacion directa sin grupos ni tablas ni promedios.
		sections: ["fixture", "llaves", "equipos"],
		name: { es: "Trofeo de Campeones", en: "Trofeo de Campeones" },
		shortName: { es: "Trofeo de Campeones", en: "Trofeo de Campeones" },
		logo: "/competitions/ar-trofeo-de-campeones.webp",
		logoWidth: 94,
		logoHeight: 160,
	},
];

/** Fases del cuadro cuando la competencia no declara `bracketPhases`. */
export const DEFAULT_BRACKET_PHASES: readonly string[] = [
	"eliminatorias",
	"final",
];

export const DEFAULT_COUNTRY: CountryCode = "AR";
export const DEFAULT_COMPETITION = "liga-profesional";
export const DEFAULT_SELECTION: Selection = {
	country: DEFAULT_COUNTRY,
	competition: DEFAULT_COMPETITION,
};

export const DEFAULT_COMPETITION_KEY = "ar/liga-profesional";

/** Clave estable "{scope}/{slug}" (p. ej. "ar/liga-profesional"). */
export function competitionKey(c: Pick<Competition, "scope" | "slug">): string {
	return `${c.scope}/${c.slug}`;
}

/**
 * Clave de catalogo de la competencia de una liga de la base (`leagues.scope`,
 * `leagues.slug`). El slug de la liga no siempre es el del catalogo (la
 * Libertadores es `conmebol-libertadores` en la base y `libertadores` en la URL).
 * Una liga fuera del catalogo conserva "{scope}/{slug}".
 */
export function competitionKeyOfLeague(
	scope: string,
	leagueSlug: string,
	catalog: readonly Competition[] = COMPETITIONS,
): string {
	const found = catalog.find(
		(c) => c.scope === scope && c.leagueSlug === leagueSlug,
	);
	return found ? competitionKey(found) : `${scope}/${leagueSlug}`;
}

/**
 * Ruta (sin idioma) del INICIO de una competencia: `/` para la competencia por
 * defecto (la LPF, el inicio de siempre) y `/{scope}/{comp}` para las demas.
 * La raiz de la LPF (`/ar/liga-profesional`) redirige a `/`: una sola URL por inicio.
 */
export function compHomeHref(compKey: string): string {
	return compKey === DEFAULT_COMPETITION_KEY ? "/" : `/${compKey}`;
}

/** Competencia por clave "{scope}/{slug}", o null si no existe. */
export function getCompetitionByKey(
	key: string | null | undefined,
): Competition | null {
	if (!key) return null;
	return COMPETITIONS.find((c) => competitionKey(c) === key) ?? null;
}

/** Competencia por defecto (la LPF); nunca null. */
export function getDefaultCompetitionEntry(): Competition {
	const found = getCompetitionByKey(DEFAULT_COMPETITION_KEY);
	if (!found)
		throw new Error("Falta la competencia por defecto en el catalogo");
	return found;
}

export function getCountry(code: string | null | undefined): Country | null {
	const up = code?.toUpperCase();
	return COUNTRIES.find((c) => c.code === up) ?? null;
}

/**
 * Competencias PUBLICAS (`live`) de un pais o ambito. Una `preview` no aparece en
 * el selector de Ajustes ni se acepta desde la cookie: no se puede elegir.
 */
export function getCompetitions(country: string): Competition[] {
	return COMPETITIONS.filter(
		(c) => c.status === "live" && c.country === country.toUpperCase(),
	);
}

/** Paises/ambitos con al menos una competencia publica (los que lista Ajustes). */
export function getLiveCountries(): Country[] {
	return COUNTRIES.filter((c) => getCompetitions(c.code).length > 0);
}

export function getCompetition(
	country: string,
	slug: string,
): Competition | null {
	return getCompetitions(country).find((c) => c.slug === slug) ?? null;
}

/** Competencia por defecto de un pais (la primera), o null si no tiene. */
export function getDefaultCompetition(country: string): Competition | null {
	return getCompetitions(country)[0] ?? null;
}

/** Paises (ISO 3166-1 alpha-2) de un header Accept-Language, en orden de preferencia (q). */
export function regionsFromAcceptLanguage(
	header: string | null | undefined,
): string[] {
	if (!header) return [];
	const items = header
		.split(",")
		.map((part, index) => {
			const [tag, ...params] = part.trim().split(";");
			const q = params
				.map((p) => /^\s*q\s*=\s*([\d.]+)\s*$/i.exec(p)?.[1])
				.find((v) => v !== undefined);
			const weight = q === undefined ? 1 : Number(q);
			const region = tag
				.split("-")
				.slice(1)
				.find((s) => /^[a-z]{2}$/i.test(s));
			return { region: region?.toUpperCase(), weight, index };
		})
		.filter(
			(i): i is { region: string; weight: number; index: number } =>
				i.region !== undefined && Number.isFinite(i.weight) && i.weight > 0,
		);
	items.sort((a, b) => b.weight - a.weight || a.index - b.index);
	return items.map((i) => i.region);
}

/**
 * Pais inicial: region del Accept-Language (es-AR -> AR), si no el pais por IP
 * (`x-vercel-ip-country`), y si el pais no tiene competencias o no se detecta, AR.
 */
export function getDefaultCountry({
	acceptLanguage,
	ipCountry,
}: {
	acceptLanguage?: string | null;
	ipCountry?: string | null;
}): CountryCode {
	const candidates = [
		...regionsFromAcceptLanguage(acceptLanguage),
		ipCountry?.trim().toUpperCase(),
	];
	for (const code of candidates) {
		// Solo paises (ISO alfa-2): `CONMEBOL` es un ambito, nunca un pais detectado.
		if (!code || !/^[A-Z]{2}$/.test(code)) continue;
		const country = getCountry(code);
		if (country && getCompetitions(country.code).length > 0) {
			return country.code;
		}
	}
	return DEFAULT_COUNTRY;
}

/** Elige la seleccion inicial completa para un pais. */
export function defaultSelectionFor(country: CountryCode): Selection {
	return {
		country,
		competition: getDefaultCompetition(country)?.slug ?? DEFAULT_COMPETITION,
	};
}

// --- Cookie `fb_comp` (preferencia, sin datos personales) ---

export const COMPETITION_COOKIE = "fb_comp";
export const COMPETITION_STORAGE_KEY = "futbolytics:competition";
export const COMPETITION_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** "AR.liga-profesional" */
export function serializeSelection(sel: Selection): string {
	return `${sel.country}.${sel.competition}`;
}

/** Valida contra el catalogo: valores desconocidos devuelven null. */
export function parseSelection(
	raw: string | null | undefined,
): Selection | null {
	if (!raw) return null;
	const [country, competition, ...rest] = raw.split(".");
	if (rest.length > 0 || !country || !competition) return null;
	const found = getCompetition(country, competition);
	return found ? { country: found.country, competition: found.slug } : null;
}

/** Valor de `Set-Cookie`/`document.cookie` (SameSite=Lax, 1 ano, sin HttpOnly: lo lee el cliente). */
export function serializeCompetitionCookie(
	sel: Selection,
	{ secure = false }: { secure?: boolean } = {},
): string {
	return [
		`${COMPETITION_COOKIE}=${serializeSelection(sel)}`,
		"Path=/",
		`Max-Age=${COMPETITION_COOKIE_MAX_AGE}`,
		"SameSite=Lax",
		...(secure ? ["Secure"] : []),
	].join("; ");
}

/** Lee `fb_comp` de un string tipo `document.cookie`. */
export function readCompetitionCookie(
	cookieString: string | null | undefined,
): Selection | null {
	if (!cookieString) return null;
	for (const part of cookieString.split(";")) {
		const [name, ...value] = part.trim().split("=");
		if (name === COMPETITION_COOKIE) return parseSelection(value.join("="));
	}
	return null;
}

// --- Rutas por competencia: /{locale}/{scope}/{comp}/{seccion}/... ---

/**
 * Secciones que MIGRARON a `/{scope}/{comp}/...` y tienen redireccion desde su URL
 * vieja (`/{locale}/tablas`...). `equipos` tambien es una seccion de competencia
 * (`/{scope}/{comp}/equipos`) pero NO figura aca: `/{locale}/equipos` sigue
 * siendo valida (todos los clubes) y no redirige.
 */
export const COMPETITION_SECTIONS: readonly CompetitionSection[] = [
	"tablas",
	"fixture",
	"llaves",
	"promedios",
];

/** Competencias publicas (`live`): las unicas que se sirven y se listan. */
export function getLiveCompetitions(
	catalog: readonly Competition[] = COMPETITIONS,
): Competition[] {
	return catalog.filter((c) => c.status === "live");
}

/**
 * Competencia de la URL (`/{scope}/{comp}`) o null si no se debe servir:
 * inexistente o no `live`. Hook de previews: hoy una competencia en `preview`
 * da 404 en todas las rutas; si algun dia se quiere previsualizarla (p. ej. con
 * un token), el unico lugar a tocar es este (y `getLiveCompetitions`).
 * Con `section`, tambien exige que la competencia la habilite.
 */
export function routeCompetition(
	scope: string | null | undefined,
	comp: string | null | undefined,
	section?: CompetitionSection,
	catalog: readonly Competition[] = COMPETITIONS,
): Competition | null {
	if (!scope || !comp) return null;
	const found = catalog.find((c) => c.scope === scope && c.slug === comp);
	if (!found || found.status !== "live") return null;
	if (section && !found.sections.includes(section)) return null;
	return found;
}

/**
 * Ruta (sin idioma) de una seccion de la competencia, con segmentos extra:
 * `compHref("ar/liga-profesional", "tablas", "apertura")` ->
 * `/ar/liga-profesional/tablas/apertura`. Ignora segmentos vacios.
 */
export function compHref(
	compKey: string,
	section: CompetitionSection,
	...rest: (string | number | null | undefined)[]
): string {
	const segs = rest
		.filter((s) => s !== null && s !== undefined && s !== "")
		.map(String);
	return ["", compKey, section, ...segs].join("/");
}

/**
 * Quita el prefijo `/{scope}/{comp}` de una ruta sin idioma si es de una
 * competencia del catalogo ("/ar/liga-profesional/tablas/x" -> "/tablas/x");
 * cualquier otra ruta vuelve igual.
 */
export function stripCompetitionPrefix(
	pathname: string,
	catalog: readonly Competition[] = COMPETITIONS,
): string {
	const m = /^\/([^/]+)\/([^/]+)(\/.*)?$/.exec(pathname);
	if (!m) return pathname;
	const known = catalog.some((c) => c.scope === m[1] && c.slug === m[2]);
	return known ? m[3] || "/" : pathname;
}

/** Competencia que corresponde a una ruta sin idioma, o null fuera de competencias. */
export function competitionFromPathname(
	pathname: string,
	catalog: readonly Competition[] = COMPETITIONS,
): Competition | null {
	const m = /^\/([^/]+)\/([^/]+)(?:\/|$)/.exec(pathname);
	if (!m) return null;
	return catalog.find((c) => c.scope === m[1] && c.slug === m[2]) ?? null;
}

/**
 * Codigo HTTP de las redirecciones de las URLs viejas (`/{locale}/tablas`...).
 * Fue 307 (temporal) durante las primeras 72 h del deploy de las rutas por
 * competencia, para poder deshacer el cambio; desde entonces es 301
 * (permanente). No volver a 307: los navegadores y buscadores cachean el 301.
 * Un test fija el valor vigente.
 */
export const LEGACY_REDIRECT_STATUS: 301 | 307 = 301;

export type RedirectRule = {
	source: string;
	destination: string;
	statusCode: 301 | 307;
};

/**
 * Redirecciones de las URLs anteriores a las rutas por competencia, a la LPF
 * (la unica competencia que existia): `/{es|en}/<sec>` y `/{es|en}/<sec>/...`.
 * Pura: la usa `next.config.ts` y se testea sin levantar nada.
 */
export function legacyRedirects(): RedirectRule[] {
	return COMPETITION_SECTIONS.flatMap((sec) => [
		{
			source: `/:locale(es|en)/${sec}`,
			destination: `/:locale/${DEFAULT_COMPETITION_KEY}/${sec}`,
			statusCode: LEGACY_REDIRECT_STATUS,
		},
		{
			source: `/:locale(es|en)/${sec}/:path*`,
			destination: `/:locale/${DEFAULT_COMPETITION_KEY}/${sec}/:path*`,
			statusCode: LEGACY_REDIRECT_STATUS,
		},
	]);
}

/**
 * Raiz de la competencia por defecto (`/{locale}/ar/liga-profesional`) -> el
 * inicio `/{locale}` (307): el inicio de la LPF vive en `/{locale}` y no se
 * duplica. Las demas competencias (`/{locale}/{scope}/{comp}`) NO redirigen:
 * la raiz es su inicio (`app/[locale]/[scope]/[comp]/page.tsx`); una raiz
 * inexistente o `preview` da 404 (el layout de competencia valida el catalogo).
 */
export function competitionRootRedirect(): RedirectRule {
	return {
		source: `/:locale(es|en)/${DEFAULT_COMPETITION_KEY}`,
		destination: "/:locale",
		statusCode: 307,
	};
}
