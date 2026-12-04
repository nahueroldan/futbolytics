/**
 * Mapas y conversiones PURAS del plantel (sin red ni base): unidades, dorsal,
 * posicion, nacionalidad y slug. Los usa `espn-roster.ts` al normalizar.
 */

export type PositionGroup = "GK" | "DEF" | "MID" | "FWD";

/** Posicion de ESPN (`position.abbreviation`: G/D/M/F) -> grupo de `positions`. */
const POSITION_GROUPS: Readonly<Record<string, PositionGroup>> = {
	G: "GK",
	D: "DEF",
	M: "MID",
	F: "FWD",
};

/** Grupo normalizado, o `null` si la posicion falta o es desconocida (ESPN manda "-"). */
export function positionGroup(
	abbreviation: string | null | undefined,
): PositionGroup | null {
	if (!abbreviation) return null;
	return POSITION_GROUPS[abbreviation.trim().toUpperCase()] ?? null;
}

/** Rangos validos de la base (CHECK de `players`, ver migracion plantel_alineaciones). */
export const HEIGHT_CM_RANGE = [140, 220] as const;
export const WEIGHT_KG_RANGE = [40, 140] as const;

const inRange = (n: number, [min, max]: readonly [number, number]) =>
	n >= min && n <= max;

/** Pulgadas -> cm (redondeo). Fuera de rango (o dato invalido) -> `null`. */
export function inchesToCm(inches: number | null | undefined): number | null {
	if (inches == null || !Number.isFinite(inches)) return null;
	const cm = Math.round(inches * 2.54);
	return inRange(cm, HEIGHT_CM_RANGE) ? cm : null;
}

/** Libras -> kg (redondeo). Fuera de rango (o dato invalido) -> `null`. */
export function poundsToKg(pounds: number | null | undefined): number | null {
	if (pounds == null || !Number.isFinite(pounds)) return null;
	const kg = Math.round(pounds * 0.45359237);
	return inRange(kg, WEIGHT_KG_RANGE) ? kg : null;
}

/** Dorsal 1..99 (ESPN lo manda como string); vacio, 0 o fuera de rango -> `null`. */
export function parseJersey(
	value: string | number | null | undefined,
): number | null {
	if (value == null) return null;
	const text = String(value).trim();
	if (!/^\d{1,3}$/.test(text)) return null;
	const n = Number.parseInt(text, 10);
	return n >= 1 && n <= 99 ? n : null;
}

/**
 * Fecha de nacimiento `YYYY-MM-DD` desde el ISO de ESPN (`1987-01-29T08:00Z`).
 * Se toma el dia tal cual lo informa la fuente (sin convertir de zona). Una fecha
 * invalida o implausible (antes de 1950 o con menos de 13 anios) -> `null`.
 */
export function parseBirthDate(
	value: string | null | undefined,
	now: Date = new Date(),
): string | null {
	if (!value) return null;
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
	if (!m) return null;
	const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const d = new Date(Date.UTC(year, month - 1, day));
	if (
		d.getUTCFullYear() !== year ||
		d.getUTCMonth() !== month - 1 ||
		d.getUTCDate() !== day
	)
		return null;
	if (year < 1950 || year > now.getUTCFullYear() - 13) return null;
	return `${m[1]}-${m[2]}-${m[3]}`;
}

export interface CountryInfo {
	/** Codigo de 2 letras de `countries.code`. */
	code: string;
	/** Nombre para insertar en `countries` si todavia no existe. */
	name: string;
}

/**
 * Abreviatura de pais de ESPN (estilo FIFA: CHI, PAR, URU, SUI, MAS...) -> codigo
 * de 2 letras + nombre. Cubre los paises que aparecen en los planteles de la
 * Liga Profesional y los habituales del futbol sudamericano y mundial; un codigo
 * ausente se trata como "nacionalidad desconocida" (ver `countryFromEspn`).
 * Se aceptan tambien los codigos ISO de 3 letras que difieren del FIFA.
 */
const COUNTRIES: Readonly<Record<string, CountryInfo>> = {
	ARG: { code: "AR", name: "Argentina" },
	URU: { code: "UY", name: "Uruguay" },
	PAR: { code: "PY", name: "Paraguay" },
	CHI: { code: "CL", name: "Chile" },
	COL: { code: "CO", name: "Colombia" },
	ECU: { code: "EC", name: "Ecuador" },
	BOL: { code: "BO", name: "Bolivia" },
	PER: { code: "PE", name: "Peru" },
	VEN: { code: "VE", name: "Venezuela" },
	BRA: { code: "BR", name: "Brazil" },
	MEX: { code: "MX", name: "Mexico" },
	USA: { code: "US", name: "United States" },
	CAN: { code: "CA", name: "Canada" },
	CRC: { code: "CR", name: "Costa Rica" },
	PAN: { code: "PA", name: "Panama" },
	HON: { code: "HN", name: "Honduras" },
	GUA: { code: "GT", name: "Guatemala" },
	SLV: { code: "SV", name: "El Salvador" },
	NCA: { code: "NI", name: "Nicaragua" },
	CUB: { code: "CU", name: "Cuba" },
	DOM: { code: "DO", name: "Dominican Republic" },
	HAI: { code: "HT", name: "Haiti" },
	JAM: { code: "JM", name: "Jamaica" },
	TRI: { code: "TT", name: "Trinidad and Tobago" },
	PUR: { code: "PR", name: "Puerto Rico" },
	CUW: { code: "CW", name: "Curacao" },
	SUR: { code: "SR", name: "Suriname" },
	GUY: { code: "GY", name: "Guyana" },
	ESP: { code: "ES", name: "Spain" },
	ITA: { code: "IT", name: "Italy" },
	FRA: { code: "FR", name: "France" },
	GER: { code: "DE", name: "Germany" },
	DEU: { code: "DE", name: "Germany" },
	POR: { code: "PT", name: "Portugal" },
	ENG: { code: "GB", name: "United Kingdom" },
	SCO: { code: "GB", name: "United Kingdom" },
	WAL: { code: "GB", name: "United Kingdom" },
	NIR: { code: "GB", name: "United Kingdom" },
	GBR: { code: "GB", name: "United Kingdom" },
	IRL: { code: "IE", name: "Ireland" },
	NED: { code: "NL", name: "Netherlands" },
	NLD: { code: "NL", name: "Netherlands" },
	BEL: { code: "BE", name: "Belgium" },
	SUI: { code: "CH", name: "Switzerland" },
	CHE: { code: "CH", name: "Switzerland" },
	AUT: { code: "AT", name: "Austria" },
	CRO: { code: "HR", name: "Croatia" },
	HRV: { code: "HR", name: "Croatia" },
	SRB: { code: "RS", name: "Serbia" },
	SVN: { code: "SI", name: "Slovenia" },
	SVK: { code: "SK", name: "Slovakia" },
	CZE: { code: "CZ", name: "Czechia" },
	POL: { code: "PL", name: "Poland" },
	HUN: { code: "HU", name: "Hungary" },
	ROU: { code: "RO", name: "Romania" },
	BUL: { code: "BG", name: "Bulgaria" },
	GRE: { code: "GR", name: "Greece" },
	GRC: { code: "GR", name: "Greece" },
	TUR: { code: "TR", name: "Turkey" },
	UKR: { code: "UA", name: "Ukraine" },
	RUS: { code: "RU", name: "Russia" },
	SWE: { code: "SE", name: "Sweden" },
	NOR: { code: "NO", name: "Norway" },
	DEN: { code: "DK", name: "Denmark" },
	DNK: { code: "DK", name: "Denmark" },
	FIN: { code: "FI", name: "Finland" },
	ISL: { code: "IS", name: "Iceland" },
	ALB: { code: "AL", name: "Albania" },
	BIH: { code: "BA", name: "Bosnia and Herzegovina" },
	MNE: { code: "ME", name: "Montenegro" },
	MKD: { code: "MK", name: "North Macedonia" },
	XKX: { code: "XK", name: "Kosovo" },
	KVX: { code: "XK", name: "Kosovo" },
	GEO: { code: "GE", name: "Georgia" },
	ARM: { code: "AM", name: "Armenia" },
	AZE: { code: "AZ", name: "Azerbaijan" },
	ISR: { code: "IL", name: "Israel" },
	SYR: { code: "SY", name: "Syria" },
	IRN: { code: "IR", name: "Iran" },
	IRQ: { code: "IQ", name: "Iraq" },
	KSA: { code: "SA", name: "Saudi Arabia" },
	SAU: { code: "SA", name: "Saudi Arabia" },
	QAT: { code: "QA", name: "Qatar" },
	UAE: { code: "AE", name: "United Arab Emirates" },
	JPN: { code: "JP", name: "Japan" },
	KOR: { code: "KR", name: "South Korea" },
	CHN: { code: "CN", name: "China" },
	IND: { code: "IN", name: "India" },
	MAS: { code: "MY", name: "Malaysia" },
	MYS: { code: "MY", name: "Malaysia" },
	THA: { code: "TH", name: "Thailand" },
	IDN: { code: "ID", name: "Indonesia" },
	PHI: { code: "PH", name: "Philippines" },
	AUS: { code: "AU", name: "Australia" },
	NZL: { code: "NZ", name: "New Zealand" },
	MAR: { code: "MA", name: "Morocco" },
	ALG: { code: "DZ", name: "Algeria" },
	TUN: { code: "TN", name: "Tunisia" },
	EGY: { code: "EG", name: "Egypt" },
	NGA: { code: "NG", name: "Nigeria" },
	GHA: { code: "GH", name: "Ghana" },
	SEN: { code: "SN", name: "Senegal" },
	CIV: { code: "CI", name: "Ivory Coast" },
	CMR: { code: "CM", name: "Cameroon" },
	COD: { code: "CD", name: "DR Congo" },
	RSA: { code: "ZA", name: "South Africa" },
	ZAF: { code: "ZA", name: "South Africa" },
	CPV: { code: "CV", name: "Cape Verde" },
	GNB: { code: "GW", name: "Guinea-Bissau" },
	GUI: { code: "GN", name: "Guinea" },
	MLI: { code: "ML", name: "Mali" },
	ANG: { code: "AO", name: "Angola" },
	GEQ: { code: "GQ", name: "Equatorial Guinea" },
	KEN: { code: "KE", name: "Kenya" },
	LBY: { code: "LY", name: "Libya" },
};

/**
 * Pais a partir de `citizenshipCountry.abbreviation` de ESPN. `null` si la
 * fuente no lo informa o el codigo no esta en la tabla (se loguea aparte: no se
 * inventa un pais).
 */
export function countryFromEspn(
	abbreviation: string | null | undefined,
): CountryInfo | null {
	if (!abbreviation) return null;
	return COUNTRIES[abbreviation.trim().toUpperCase()] ?? null;
}

/** Slug kebab ASCII de un nombre (sin tildes); sin letras queda "jugador". */
export function kebab(name: string): string {
	const base = name
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	return base || "jugador";
}

const SLUG_MAX = 150;

/**
 * Slug estable de un jugador: kebab del nombre + `-` + id de ESPN. El id garantiza
 * la unicidad; el slug se calcula UNA vez al crear el jugador y no se actualiza
 * si despues cambia el nombre.
 */
export function playerSlug(name: string, espnId: string): string {
	const suffix = `-${kebab(espnId)}`;
	const base = kebab(name)
		.slice(0, SLUG_MAX - suffix.length)
		.replace(/-+$/, "");
	return `${base || "jugador"}${suffix}`;
}
