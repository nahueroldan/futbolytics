/**
 * Paises y competencias. Hoy solo existe la Liga Profesional Argentina; el
 * resto de la app todavia asume esa unica competencia (ver AGENTS.md,
 * "Competencias y paises"). Todo aca es puro: se usa en el middleware, en
 * componentes cliente y en tests.
 */

export type CountryCode = "AR";

export type Country = {
	code: CountryCode;
	name: { es: string; en: string };
};

export type Competition = {
	slug: string;
	country: CountryCode;
	name: { es: string; en: string };
	/** Logo en /public; `logoWidth`/`logoHeight` evitan layout shift. */
	logo: string;
	logoWidth: number;
	logoHeight: number;
};

export type Selection = { country: CountryCode; competition: string };

export const COUNTRIES: readonly Country[] = [
	{ code: "AR", name: { es: "Argentina", en: "Argentina" } },
];

export const COMPETITIONS: readonly Competition[] = [
	{
		slug: "liga-profesional",
		country: "AR",
		name: { es: "Liga Profesional", en: "Liga Profesional" },
		logo: "/competitions/ar-liga-profesional.webp",
		logoWidth: 94,
		logoHeight: 160,
	},
];

export const DEFAULT_COUNTRY: CountryCode = "AR";
export const DEFAULT_COMPETITION = "liga-profesional";
export const DEFAULT_SELECTION: Selection = {
	country: DEFAULT_COUNTRY,
	competition: DEFAULT_COMPETITION,
};

export function getCountry(code: string | null | undefined): Country | null {
	const up = code?.toUpperCase();
	return COUNTRIES.find((c) => c.code === up) ?? null;
}

export function getCompetitions(country: string): Competition[] {
	return COMPETITIONS.filter((c) => c.country === country.toUpperCase());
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
