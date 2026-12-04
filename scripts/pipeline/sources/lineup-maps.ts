/**
 * Mapas y calculos PUROS de las alineaciones (sin red ni base): minutos de ESPN
 * ("45'+2'"), minutos jugados derivados, posicion fina -> grupo y formacion.
 * Los usa `espn-lineup.ts` al normalizar y `lineup-invariants.ts` al validar.
 */
import { type PositionGroup, positionGroup } from "./roster-maps";

/** Misma regla que el CHECK de `match_lineups.formation`. */
export const FORMATION_RE = /^[0-9]{1,2}(-[0-9]{1,2}){1,5}$/;

/** Jugadores de campo de una formacion valida (el arquero no se cuenta). */
export const OUTFIELD_PLAYERS = 10;

/** Formacion `4-2-3-1` limpia, o `null` si falta o no cumple el formato. */
export function parseFormation(
	value: string | null | undefined,
): string | null {
	const text = value?.trim();
	return text && FORMATION_RE.test(text) ? text : null;
}

/** Formacion valida Y coherente: sus lineas suman los 10 jugadores de campo. */
export function isCoherentFormation(value: string | null | undefined): boolean {
	const formation = parseFormation(value);
	if (!formation) return false;
	const sum = formation.split("-").reduce((acc, n) => acc + Number(n), 0);
	return sum === OUTFIELD_PLAYERS;
}

/**
 * Minuto de un `clock.displayValue` de ESPN: `"85'"` -> 85; con tiempo agregado
 * se suma (`"45'+2'"`, `"90+3'"` -> 93; `"120'+1'"` -> 121). Cualquier otro
 * formato (vacio, texto) -> `null`.
 */
export function parseClockMinute(
	value: string | null | undefined,
): number | null {
	if (!value) return null;
	const m = /^\s*(\d{1,3})\s*'?\s*(?:\+\s*(\d{1,2})\s*'?)?\s*$/.exec(value);
	if (!m) return null;
	return Number(m[1]) + (m[2] ? Number(m[2]) : 0);
}

/**
 * Codigo fino de posicion de ESPN -> grupo normalizado. Es el mismo mapa que la
 * tabla `position_codes` (migraciones 20261204140000 y 20261204150000); un test los compara. `SUB`
 * (suplente) no tiene grupo.
 */
export const POSITION_CODE_GROUPS: Readonly<Record<string, PositionGroup>> = {
	G: "GK",
	SW: "DEF",
	CD: "DEF",
	"CD-L": "DEF",
	"CD-R": "DEF",
	LB: "DEF",
	RB: "DEF",
	DM: "MID",
	CM: "MID",
	"CM-L": "MID",
	"CM-R": "MID",
	M: "MID",
	LM: "MID",
	RM: "MID",
	AM: "MID",
	"AM-L": "MID",
	"AM-R": "MID",
	F: "FWD",
	LF: "FWD",
	RF: "FWD",
	"CF-L": "FWD",
	"CF-R": "FWD",
	RCF: "FWD",
};

/**
 * Grupo de un codigo fino. Un codigo desconocido cae al mapa de una letra del
 * plantel (G/D/M/F); si tampoco esta ahi (o es `SUB`) -> `null`.
 */
export function positionGroupFromCode(
	code: string | null | undefined,
): PositionGroup | null {
	if (!code) return null;
	const key = code.trim().toUpperCase();
	return POSITION_CODE_GROUPS[key] ?? positionGroup(key);
}

/** Codigo fino normalizado (mayusculas, sin espacios) o `null` si viene vacio. */
export function cleanPositionCode(
	code: string | null | undefined,
): string | null {
	const text = code?.trim().toUpperCase();
	return text ? text.slice(0, 8) : null;
}

/** Minutos reglamentarios de un partido. */
export const REGULATION_MINUTES = 90;
/** Con alargue. */
export const EXTRA_TIME_MINUTES = 120;

/**
 * Fin del partido segun el estado de ESPN: `STATUS_FINAL_AET` (alargue) y
 * `STATUS_FINAL_PEN` (alargue + penales: en los datos medidos tambien hubo
 * tiempo extra) llegan a 120; el resto, a 90.
 */
export function matchEndMinute(statusName: string | null | undefined): number {
	const s = statusName?.toUpperCase() ?? "";
	return s.endsWith("FINAL_AET") || s.endsWith("FINAL_PEN")
		? EXTRA_TIME_MINUTES
		: REGULATION_MINUTES;
}

/** Jugadas de un jugador que importan para los minutos, ya con su minuto parseado. */
export interface PlayMinutes {
	/** Minutos de sus sustituciones, ordenados. */
	substitutions: number[];
	/** Minuto de su roja directa o doble amarilla, si hubo. */
	redCard: number | null;
}

export function extractPlayMinutes(
	plays: ReadonlyArray<{
		minute: number | null;
		substitution: boolean;
		redCard: boolean;
	}>,
): PlayMinutes {
	const substitutions = plays
		.filter((p) => p.substitution && p.minute !== null)
		.map((p) => p.minute as number)
		.sort((a, b) => a - b);
	const reds = plays
		.filter((p) => p.redCard && p.minute !== null)
		.map((p) => p.minute as number);
	return { substitutions, redCard: reds.length > 0 ? Math.min(...reds) : null };
}

export interface MinutesInput {
	isStarter: boolean;
	subbedIn: boolean;
	subbedOut: boolean;
	/** Minuto de entrada (suplente que entro) o `null` si no se conoce. */
	inMinute: number | null;
	/** Minuto de salida por cambio o `null` si no se conoce. */
	outMinute: number | null;
	/** Minuto de expulsion o `null`. */
	redMinute: number | null;
}

export interface MinutesResult {
	/** Minutos jugados; `null` si faltan datos para derivarlos. */
	minutes: number | null;
	subbedInMinute: number | null;
	subbedOutMinute: number | null;
}

/** Tope del CHECK de la base (0..150). */
const MAX_STORED_MINUTE = 150;

const clampStored = (n: number) => Math.max(0, Math.min(n, MAX_STORED_MINUTE));

/**
 * Minutos jugados DERIVADOS (ESPN no los informa), con `end` = fin del partido
 * (90, o 120 con alargue):
 * - titular que no sale: `end` (o el minuto de su roja);
 * - titular reemplazado: el minuto de salida;
 * - suplente que entra: `end` (o salida/roja) menos el minuto de entrada;
 * - suplente que no entra: 0.
 * El tiempo agregado se suma al minuto del cambio (`90+3` = 93) pero los minutos
 * jugados se acotan a `end`; quien entro juega al menos 1. Si faltan el minuto de
 * entrada/salida de un cambio, `minutes` queda `null` (no se inventa).
 */
export function deriveMinutes(p: MinutesInput, end: number): MinutesResult {
	const out = p.subbedOut ? p.outMinute : null;
	const subbedOutMinute = out !== null ? clampStored(out) : null;

	if (p.isStarter) {
		if (p.subbedOut && out === null)
			return { minutes: null, subbedInMinute: null, subbedOutMinute: null };
		const stop = out ?? p.redMinute ?? end;
		return {
			minutes: Math.max(0, Math.min(stop, end)),
			subbedInMinute: null,
			subbedOutMinute,
		};
	}

	if (!p.subbedIn)
		return { minutes: 0, subbedInMinute: null, subbedOutMinute: null };
	if (p.inMinute === null || (p.subbedOut && out === null))
		return {
			minutes: null,
			subbedInMinute: p.inMinute !== null ? clampStored(p.inMinute) : null,
			subbedOutMinute,
		};
	const stop = out ?? p.redMinute ?? end;
	return {
		minutes: Math.max(1, Math.min(stop, end) - Math.min(p.inMinute, end)),
		subbedInMinute: clampStored(p.inMinute),
		subbedOutMinute,
	};
}
