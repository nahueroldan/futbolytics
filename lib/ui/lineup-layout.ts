import type { PositionGroup } from "./squad";

/**
 * Distribucion de los 11 titulares sobre la cancha (vertical: el arquero abajo,
 * el ataque arriba). Coordenadas en % del ancho (x) y del alto (y) de la cancha.
 *
 * Criterio:
 * - El arquero es el titular con grupo GK / codigo `G` (si no, el de menor
 *   `formation_place`).
 * - Los 10 de campo se ordenan por `formation_place` (ESPN los numera por linea:
 *   defensa, medio, ataque) y se cortan en filas segun la formacion (`4-2-3-1`
 *   -> 4, 2, 3, 1). Si la formacion falta, es rara o no suma 10, las filas salen
 *   del grupo de posicion de cada jugador (DEF / MID / FWD).
 * - Dentro de una fila el lado sale del codigo fino de ESPN (sufijo `-L` / `-R`
 *   o prefijo `L` / `R`: `LB`, `RM`, `CD-L`...); los laterales y volantes
 *   abiertos pesan mas que los centrales. Sin pistas, queda el orden de
 *   `formation_place` de izquierda a derecha (supuesto, solo de respaldo).
 */

export interface LineupSlot {
	id: string;
	formationPlace: number | null;
	/** Codigo fino de ESPN (G, CD-L, CM-R, LB...), sin FK. */
	positionCode: string | null;
	group: PositionGroup | null;
}

export interface PitchSpot {
	id: string;
	/** % del ancho de la cancha (0 = izquierda). */
	x: number;
	/** % del alto de la cancha (0 = arriba, ataque). */
	y: number;
	/** 0 = arquero, 1.. = filas de campo de atras hacia adelante. */
	line: number;
}

/** `4-2-3-1` -> [4, 2, 3, 1]; null si no es una formacion valida. */
export function parseFormation(
	formation: string | null | undefined,
): number[] | null {
	if (!formation || !/^\d{1,2}(-\d{1,2}){1,5}$/.test(formation)) return null;
	const lines = formation.split("-").map(Number);
	return lines.every((n) => n > 0) ? lines : null;
}

/**
 * Peso lateral de un codigo fino: negativo = izquierda, positivo = derecha, 0 =
 * centro o desconocido. +-2 para los abiertos (LB, RM, LW...), +-1 para los
 * centrales con lado (CD-L, CM-R, AM-L).
 */
export function sideWeight(code: string | null | undefined): number {
	const c = code?.trim().toUpperCase();
	if (!c) return 0;
	if (/^[A-Z]+-L$/.test(c)) return -1;
	if (/^[A-Z]+-R$/.test(c)) return 1;
	if (c === "RCF") return 1;
	if (c === "LCF") return -1;
	if (/^L[A-Z]{1,3}$/.test(c)) return -2;
	if (/^R[A-Z]{1,3}$/.test(c)) return 2;
	return 0;
}

const FIELD_GROUP_ORDER: Record<PositionGroup, number> = {
	GK: 0,
	DEF: 1,
	MID: 2,
	FWD: 3,
};

function byPlace(a: LineupSlot, b: LineupSlot): number {
	return (
		(a.formationPlace ?? Number.POSITIVE_INFINITY) -
		(b.formationPlace ?? Number.POSITIVE_INFINITY)
	);
}

/** Filas de campo segun los grupos de posicion (respaldo para formaciones raras). */
function linesFromGroups(field: LineupSlot[]): LineupSlot[][] {
	const buckets: LineupSlot[][] = [[], [], []];
	for (const p of field) {
		const g = p.group ?? "MID";
		buckets[Math.max(0, Math.min(2, FIELD_GROUP_ORDER[g] - 1))].push(p);
	}
	return buckets.filter((b) => b.length > 0);
}

/** Posiciones x de `n` jugadores en una fila (centradas, mas abiertas con mas gente). */
function rowXs(n: number): number[] {
	if (n <= 1) return [50];
	const half = [0, 0, 18, 30, 36, 42, 43][Math.min(n, 6)];
	return Array.from(
		{ length: n },
		(_, i) => Math.round((50 - half + (2 * half * i) / (n - 1)) * 100) / 100,
	);
}

const GK_Y = 89;
const FIELD_TOP_Y = 12;
const FIELD_BOTTOM_Y = 72;

function rowY(index: number, rows: number): number {
	if (rows <= 1) return 42;
	return (
		Math.round(
			(FIELD_BOTTOM_Y - ((FIELD_BOTTOM_Y - FIELD_TOP_Y) * index) / (rows - 1)) *
				100,
		) / 100
	);
}

/**
 * Coordenadas de los titulares, en orden de lectura: arquero, y cada fila de
 * atras hacia adelante, de izquierda a derecha. Devuelve [] sin titulares.
 */
export function layoutFormation(
	starters: readonly LineupSlot[],
	formation: string | null | undefined,
): PitchSpot[] {
	if (starters.length === 0) return [];
	const gk =
		starters.find((p) => p.group === "GK" || p.positionCode === "G") ??
		[...starters].sort(byPlace)[0];
	const field = starters.filter((p) => p !== gk).sort(byPlace);

	const parsed = parseFormation(formation);
	let rows: LineupSlot[][];
	if (parsed && parsed.reduce((a, b) => a + b, 0) === field.length) {
		let at = 0;
		rows = parsed.map((n) => {
			const row = field.slice(at, at + n);
			at += n;
			return row;
		});
	} else {
		rows = linesFromGroups(field);
	}

	const out: PitchSpot[] = [{ id: gk.id, x: 50, y: GK_Y, line: 0 }];
	rows.forEach((row, i) => {
		const ordered = [...row].sort(
			(a, b) =>
				sideWeight(a.positionCode) - sideWeight(b.positionCode) ||
				byPlace(a, b),
		);
		const xs = rowXs(ordered.length);
		const y = rowY(i, rows.length);
		ordered.forEach((p, n) => {
			out.push({ id: p.id, x: xs[n], y, line: i + 1 });
		});
	});
	return out;
}

/**
 * Perspectiva de la cancha (vista tipo transmision): un trapecio, mas angosto
 * arriba (el arco rival) y del ancho completo abajo. Las coordenadas de
 * `layoutFormation` son las de una cancha plana; estas dos funciones llevan una
 * posicion a la cancha en perspectiva.
 */
/** Ancho relativo de la cancha arriba (0..1); abajo es 1. */
export const PITCH_TOP_WIDTH = 0.64;
/** Escala de la carta mas lejana (arriba) respecto de la mas cercana (abajo). */
export const CARD_MIN_SCALE = 0.84;

/** Factor de ancho (PITCH_TOP_WIDTH..1) de la cancha a la altura `y` (% del alto). */
export function perspectiveWidth(y: number): number {
	const t = Math.min(100, Math.max(0, y)) / 100;
	return (
		Math.round((PITCH_TOP_WIDTH + (1 - PITCH_TOP_WIDTH) * t) * 1000) / 1000
	);
}

/** Escala de la carta a la altura `y`: las lejanas (arriba) son un poco mas chicas. */
export function cardScale(y: number): number {
	const t = Math.min(100, Math.max(0, y)) / 100;
	return Math.round((CARD_MIN_SCALE + (1 - CARD_MIN_SCALE) * t) * 1000) / 1000;
}

/** Posicion horizontal en % tras la perspectiva (se angosta hacia el centro arriba). */
export function perspectiveX(x: number, y: number): number {
	return Math.round((50 + (x - 50) * perspectiveWidth(y)) * 100) / 100;
}

/** Ancho minimo (%) de la tipografia condensada de los nombres de la carta. */
export const NAME_MIN_STRETCH = 58;

/**
 * `font-stretch` (%) para que un nombre entre en el ancho de la carta (~48px a
 * 12px de alto) sin cortar palabras: Archivo tiene eje de ancho, asi que las
 * palabras largas (Ascacibar, Breitenbruch) se condensan en vez de partirse o
 * perder letras. `lines` es la cantidad de renglones disponibles; una palabra
 * sola no se parte, por eso cuenta tambien la mas larga. Entre
 * `NAME_MIN_STRETCH` y 100.
 */
export function nameStretch(name: string, lines = 2): number {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const longest = Math.max(1, ...words.map((w) => w.length));
	const total = Math.max(1, name.trim().length);
	const byWord = Math.floor(640 / longest);
	const byTotal = Math.floor((lines * 620) / total);
	return Math.min(100, Math.max(NAME_MIN_STRETCH, Math.min(byWord, byTotal)));
}

/** Iniciales para el avatar: primera letra del nombre y de la ultima palabra. */
export function playerInitials(name: string): string {
	const words = name
		.trim()
		.split(/\s+/)
		.filter((w) => /\p{L}/u.test(w));
	if (words.length === 0) return "?";
	const first = Array.from(words[0].replace(/^[^\p{L}]+/u, ""))[0] ?? "";
	if (words.length === 1) {
		return Array.from(words[0].replace(/[^\p{L}]/gu, ""))
			.slice(0, 2)
			.join("")
			.toUpperCase();
	}
	const last = Array.from(
		words[words.length - 1].replace(/^[^\p{L}]+/u, ""),
	)[0];
	return `${first}${last ?? ""}`.toUpperCase();
}

/** Etiquetas finas de posicion (cortas, para la cartita y el aria-label). */
const FINE_ES: Record<string, string> = {
	G: "ARQ",
	SW: "LIB",
	CD: "DFC",
	"CD-L": "DFC",
	"CD-R": "DFC",
	LB: "LI",
	RB: "LD",
	LWB: "LI",
	RWB: "LD",
	DM: "MCD",
	"DM-L": "MCD",
	"DM-R": "MCD",
	CM: "MC",
	"CM-L": "MC",
	"CM-R": "MC",
	LM: "EI",
	RM: "ED",
	AM: "MCO",
	"AM-L": "EI",
	"AM-R": "ED",
	LW: "EI",
	RW: "ED",
	LF: "EI",
	RF: "ED",
	F: "DC",
	CF: "DC",
	"CF-L": "DC",
	"CF-R": "DC",
	RCF: "DC",
	LCF: "DC",
	ST: "DC",
};

const FINE_EN: Record<string, string> = {
	G: "GK",
	SW: "SW",
	CD: "CB",
	"CD-L": "CB",
	"CD-R": "CB",
	LB: "LB",
	RB: "RB",
	LWB: "LWB",
	RWB: "RWB",
	DM: "DM",
	"DM-L": "DM",
	"DM-R": "DM",
	CM: "CM",
	"CM-L": "CM",
	"CM-R": "CM",
	LM: "LM",
	RM: "RM",
	AM: "AM",
	"AM-L": "LW",
	"AM-R": "RW",
	LW: "LW",
	RW: "RW",
	LF: "LW",
	RF: "RW",
	F: "ST",
	CF: "ST",
	"CF-L": "ST",
	"CF-R": "ST",
	RCF: "ST",
	LCF: "ST",
	ST: "ST",
};

const GROUP_ES: Record<PositionGroup, string> = {
	GK: "ARQ",
	DEF: "DEF",
	MID: "MED",
	FWD: "DEL",
};

/**
 * Etiqueta corta de posicion: la fina si la conocemos (LI, DFC, MCO, DC...) y,
 * si no, la del grupo (ARQ/DEF/MED/DEL). `—` sin ningun dato.
 */
export function positionLabel(
	code: string | null | undefined,
	group: PositionGroup | null | undefined,
	lang: "es" | "en",
): string {
	const c = code?.trim().toUpperCase();
	const fine = c ? (lang === "en" ? FINE_EN[c] : FINE_ES[c]) : undefined;
	if (fine) return fine;
	if (group) return lang === "en" ? group : GROUP_ES[group];
	return "—";
}
