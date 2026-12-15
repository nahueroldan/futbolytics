import type { PositionGroup } from "./squad";

/**
 * Distribucion de los 11 titulares sobre la cancha (vertical: el arquero abajo,
 * el ataque arriba). Coordenadas en % del ancho (x) y del alto (y) de la cancha.
 *
 * Criterio (corregido el 2026-12-14, evento de ESPN 401938808):
 * - `formation_place` NO va fila por fila: ESPN lo numera con la plantilla FIJA
 *   de cada formacion (en `4-2-3-1`: defensa = 2, 3, 5, 6; doble pivote = 4 y 8;
 *   linea de tres = 7, 10, 11; punta = 9). Cortar los lugares ordenados segun los
 *   conteos de la formacion mezclaba filas (un DFC como volante, un volante en la
 *   defensa, un delantero en la linea de tres).
 * - El arquero es el titular con grupo GK / codigo `G` (si no, el de menor
 *   `formation_place`).
 * - La FILA sale primero del codigo fino de posicion (`depthOf`: defensa < DM <
 *   CM < LM/RM < AM < extremos < CF < F) y de los conteos de la formacion: los 10
 *   de campo se ordenan por profundidad y se cortan (`4-2-3-1` -> 4, 2, 3, 1).
 *   Si algun codigo es ambiguo (M generico, codigo desconocido) y la formacion
 *   tiene plantilla verificada (`TEMPLATES`), manda la plantilla de ESPN.
 * - Respaldo documentado: sin formacion valida (falta, rara o no suma 10), o si
 *   el resultado contradice un codigo duro (un defensor fuera de la primera
 *   fila, un delantero fuera de las dos ultimas), las filas salen del grupo de
 *   posicion (DEF / MID / FWD). Sin ningun codigo fino se corta por
 *   `formation_place` (supuesto historico). Nunca se pierde ni se repite un
 *   jugador.
 * - Dentro de una fila el lado sale del codigo fino (sufijo `-L` / `-R` o
 *   prefijo `L` / `R`: `LB`, `RM`, `CD-L`...; los laterales y volantes abiertos
 *   pesan mas que los centrales) y, si falta, de los numeros tipicos de ESPN
 *   (2 y 7 derecha, 3 y 11 izquierda) cuando la formacion tiene plantilla; el
 *   resto, por `formation_place` de izquierda a derecha.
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
	/** Cantidad de filas de campo (sin el arquero). */
	lines: number;
	/** Jugadores de la fila de este lugar (1 para el arquero). */
	size: number;
	/** Jugadores de la primera fila de campo (la defensa). */
	back: number;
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

/**
 * Profundidad de un codigo fino de ESPN (mas bajo = mas cerca del arco propio).
 * Solo importa el orden: los conteos de la formacion deciden donde se corta.
 */
const DEPTH: Readonly<Record<string, number>> = {
	SW: 1,
	CD: 1,
	"CD-L": 1,
	"CD-R": 1,
	LB: 1,
	RB: 1,
	LWB: 1.5,
	RWB: 1.5,
	DM: 2,
	"DM-L": 2,
	"DM-R": 2,
	CM: 3,
	"CM-L": 3,
	"CM-R": 3,
	LM: 3.2,
	RM: 3.2,
	AM: 4,
	"AM-L": 4,
	"AM-R": 4,
	LW: 4.5,
	RW: 4.5,
	LF: 4.6,
	RF: 4.6,
	CF: 5,
	"CF-L": 5,
	"CF-R": 5,
	LCF: 5,
	RCF: 5,
	F: 6,
	ST: 6,
};

/** Profundidad por grupo cuando el codigo fino falta o es ambiguo (`M`, desconocido). */
const GROUP_DEPTH: Record<PositionGroup, number> = {
	GK: 0,
	DEF: 1,
	MID: 3.1,
	FWD: 5.5,
};

/** Codigos duros: un defensor central o lateral solo puede estar en la primera fila. */
const HARD_DEF = new Set(["SW", "CD", "CD-L", "CD-R", "LB", "RB"]);
/** Un delantero puro solo puede estar en las dos ultimas filas. */
const HARD_FWD = new Set(["F", "ST", "CF", "CF-L", "CF-R", "RCF", "LCF"]);

function codeOf(p: LineupSlot): string | null {
	return p.positionCode?.trim().toUpperCase() || null;
}

/** Profundidad de un titular y si es ambiguo (codigo ausente, generico o desconocido). */
function depthOf(p: LineupSlot): { depth: number; ambiguous: boolean } {
	const c = codeOf(p);
	const known = c ? DEPTH[c] : undefined;
	if (known !== undefined) return { depth: known, ambiguous: false };
	return { depth: GROUP_DEPTH[p.group ?? "MID"], ambiguous: true };
}

/**
 * Plantillas de `formation_place` por fila (atras -> adelante), verificadas con
 * los summary de ESPN de los ultimos partidos de los 30 equipos de la LPF
 * (2026-12-14, ver AGENTS.md). Cada formacion numera sus lugares con una
 * plantilla fija; no es un orden fila por fila.
 */
const TEMPLATES: Readonly<Record<string, readonly (readonly number[])[]>> = {
	"4-2-3-1": [[2, 3, 5, 6], [4, 8], [7, 10, 11], [9]],
	"4-3-3": [
		[2, 3, 5, 6],
		[4, 7, 8],
		[9, 10, 11],
	],
	"4-4-2": [
		[2, 3, 5, 6],
		[4, 7, 8, 11],
		[9, 10],
	],
	"4-4-1-1": [[2, 3, 5, 6], [4, 7, 8, 11], [10], [9]],
	"4-1-4-1": [[2, 3, 5, 6], [4], [7, 8, 10, 11], [9]],
	"4-3-1-2": [[2, 3, 5, 6], [4, 7, 11], [8], [9, 10]],
	"4-2-2-2": [
		[2, 3, 5, 6],
		[4, 8],
		[7, 11],
		[9, 10],
	],
	"5-3-2": [
		[2, 3, 4, 5, 6],
		[7, 8, 11],
		[9, 10],
	],
	"3-4-2-1": [[4, 5, 6], [2, 3, 7, 8], [10, 11], [9]],
	"3-4-3": [
		[4, 5, 6],
		[2, 3, 7, 8],
		[9, 10, 11],
	],
};

/** Filas segun la plantilla de ESPN, o `null` si no hay plantilla o no calza con los lugares. */
function linesFromTemplate(
	field: LineupSlot[],
	formation: string | null | undefined,
): LineupSlot[][] | null {
	const tpl = formation ? TEMPLATES[formation] : undefined;
	if (!tpl) return null;
	const byNumber = new Map<number, LineupSlot>();
	for (const p of field) {
		if (p.formationPlace === null || byNumber.has(p.formationPlace))
			return null;
		byNumber.set(p.formationPlace, p);
	}
	const rows = tpl.map((places) =>
		places.map((n) => byNumber.get(n)).filter((p): p is LineupSlot => !!p),
	);
	return rows.every((r, i) => r.length === tpl[i].length) ? rows : null;
}

/** Filas por profundidad del codigo fino, cortadas con los conteos de la formacion. */
function linesFromDepth(field: LineupSlot[], counts: number[]): LineupSlot[][] {
	const sorted = [...field].sort(
		(a, b) => depthOf(a).depth - depthOf(b).depth || byPlace(a, b),
	);
	let at = 0;
	return counts.map((n) => {
		const row = sorted.slice(at, at + n);
		at += n;
		return row;
	});
}

/** Los codigos duros no se contradicen: defensores en la primera fila, delanteros en las ultimas. */
function respectsHardCodes(rows: LineupSlot[][]): boolean {
	return rows.every((row, i) =>
		row.every((p) => {
			const c = codeOf(p);
			if (!c) return true;
			if (HARD_DEF.has(c)) return i === 0;
			if (HARD_FWD.has(c)) return i >= rows.length - 2 && i > 0;
			return true;
		}),
	);
}

/** Peso lateral por numero tipico de ESPN (solo si el codigo no dice el lado). */
function placeSide(p: LineupSlot, backSize: number): number {
	switch (p.formationPlace) {
		case 2:
		case 7:
			return 2;
		case 3:
		case 11:
			return -2;
		case 5:
			return backSize >= 4 ? 1 : 0;
		case 6:
			return backSize >= 4 ? -1 : 0;
		default:
			return 0;
	}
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
	const fits = parsed && parsed.reduce((x, y) => x + y, 0) === field.length;
	let chosen: LineupSlot[][] | null = null;
	let verified = false;
	if (fits) {
		const anyCode = field.some((p) => !depthOf(p).ambiguous);
		if (!anyCode) {
			// Sin ningun codigo fino: supuesto historico, orden de formation_place.
			let at = 0;
			chosen = parsed.map((n) => {
				const row = field.slice(at, at + n);
				at += n;
				return row;
			});
		} else {
			const byTemplate = linesFromTemplate(field, formation);
			const template =
				byTemplate && respectsHardCodes(byTemplate) ? byTemplate : null;
			const byDepth = linesFromDepth(field, parsed);
			const depth = respectsHardCodes(byDepth) ? byDepth : null;
			const ambiguous = field.some((p) => depthOf(p).ambiguous);
			chosen = ambiguous ? (template ?? depth) : (depth ?? template);
			verified = chosen !== null && chosen === template;
		}
	}
	const rows = chosen ?? linesFromGroups(field);

	const back = rows[0]?.length ?? 0;
	const out: PitchSpot[] = [
		{ id: gk.id, x: 50, y: GK_Y, line: 0, lines: rows.length, size: 1, back },
	];
	rows.forEach((row, i) => {
		const ordered = [...row].sort(
			(a, b) =>
				sideWeight(a.positionCode) - sideWeight(b.positionCode) ||
				(verified ? placeSide(a, back) - placeSide(b, back) : 0) ||
				byPlace(a, b),
		);
		const xs = rowXs(ordered.length);
		const y = rowY(i, rows.length);
		ordered.forEach((p, n) => {
			out.push({
				id: p.id,
				x: xs[n],
				y,
				line: i + 1,
				lines: rows.length,
				size: ordered.length,
				back,
			});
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

/** Contexto de fila de un lugar de la cancha (lo que `layoutFormation` ya calculo). */
export type RowContext = Pick<PitchSpot, "line" | "lines" | "size" | "back">;

/**
 * Codigo fino que se muestra segun la FILA en la que cayo el jugador. ESPN
 * rotula los lugares de la plantilla con LM/RM aunque no sean extremos (el
 * doble pivote del 4-2-3-1 y los interiores del 4-3-3 vienen como LM/RM, y los
 * carrileros de una linea de 3 tambien). Solo se reescriben LM y RM, y solo en
 * la primera fila de mediocampo:
 * - con 3 o menos defensores atras son los carrileros (LWB / RWB: LI / LD);
 * - si la fila tiene 3 o menos jugadores son volantes centrales (CM: MC);
 * - en una fila de 4 o mas (4-4-2, 4-4-1-1) siguen siendo volantes por
 *   afuera (LM / RM: EI / ED).
 * Cualquier otro caso, o sin contexto, conserva el codigo fino (no se inventa).
 */
export function rowPositionCode(
	code: string | null | undefined,
	ctx: RowContext | null | undefined,
): string | null {
	const c = code?.trim().toUpperCase() || null;
	if (!c || !ctx || (c !== "LM" && c !== "RM")) return c;
	if (ctx.line !== 2 || ctx.lines < 3) return c;
	if (ctx.back > 0 && ctx.back <= 3) return c === "LM" ? "LWB" : "RWB";
	if (ctx.size <= 3) return "CM";
	return c;
}
