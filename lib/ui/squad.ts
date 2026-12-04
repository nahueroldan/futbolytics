/**
 * Plantel de un equipo: agrupado por posicion, edad y etiquetas. Funciones
 * puras (sin base ni reloj implicito) para poder probarlas.
 */

export const POSITION_GROUPS = ["GK", "DEF", "MID", "FWD"] as const;
export type PositionGroup = (typeof POSITION_GROUPS)[number];
/** `UNK`: jugador sin posicion cargada (se muestra al final, no se oculta). */
export type SquadGroupKey = PositionGroup | "UNK";

export interface SquadPlayerLike {
	id: string;
	name: string;
	shirt: number | null;
	group: PositionGroup | null;
}

/** Normaliza el texto de la base (`players.position`) a un grupo conocido. */
export function toPositionGroup(
	value: string | null | undefined,
): PositionGroup | null {
	const v = value?.trim().toUpperCase();
	return (POSITION_GROUPS as readonly string[]).includes(v ?? "")
		? (v as PositionGroup)
		: null;
}

/**
 * Edad cumplida a `now` desde una fecha `YYYY-MM-DD`. Null si falta la fecha,
 * es invalida, es futura o da una edad absurda (> 60).
 */
export function ageFromBirth(
	dateOfBirth: string | null | undefined,
	now: Date,
): number | null {
	if (!dateOfBirth) return null;
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth);
	if (!m) return null;
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
	let age = now.getUTCFullYear() - y;
	const beforeBirthday =
		now.getUTCMonth() + 1 < mo ||
		(now.getUTCMonth() + 1 === mo && now.getUTCDate() < d);
	if (beforeBirthday) age -= 1;
	return age >= 0 && age <= 60 ? age : null;
}

/** Dorsal primero (sin dorsal al final), despues nombre. Estable y sin mutar. */
export function compareSquad(a: SquadPlayerLike, b: SquadPlayerLike): number {
	const sa = a.shirt ?? Number.POSITIVE_INFINITY;
	const sb = b.shirt ?? Number.POSITIVE_INFINITY;
	if (sa !== sb) return sa < sb ? -1 : 1;
	return a.name.localeCompare(b.name, "es");
}

export interface SquadGroup<T extends SquadPlayerLike> {
	key: SquadGroupKey;
	players: T[];
}

/** Arqueros, defensores, mediocampistas, delanteros (y sin posicion); omite los grupos vacios. */
export function groupSquad<T extends SquadPlayerLike>(
	players: readonly T[],
): SquadGroup<T>[] {
	const keys: SquadGroupKey[] = [...POSITION_GROUPS, "UNK"];
	return keys
		.map((key) => ({
			key,
			players: players
				.filter((p) => (p.group ?? "UNK") === key)
				.sort(compareSquad),
		}))
		.filter((g) => g.players.length > 0);
}

/** Abreviatura del grupo (avatar del plantel): ARQ/DEF/MED/DEL o GK/DEF/MID/FWD. */
export function groupAbbr(
	group: PositionGroup | null,
	lang: "es" | "en",
): string {
	if (!group) return "—";
	if (lang === "en") return group;
	return { GK: "ARQ", DEF: "DEF", MID: "MED", FWD: "DEL" }[group];
}

export interface SeasonStats {
	played: number;
	starts: number;
	minutes: number;
	goals: number;
	assists: number;
	yellowCards: number;
	redCards: number;
	shots: number;
	shotsOnTarget: number;
	saves: number;
	fouls: number;
}

/** Valor de una celda de stats: `—` si el jugador no tiene stats cargadas. */
export function statValue(
	stats: SeasonStats | null | undefined,
	key: keyof SeasonStats,
): string {
	return stats ? String(stats[key]) : "—";
}

/** Altura como `1,82 m` (es) o `1.82 m` (en); null si falta. */
export function heightLabel(
	cm: number | null | undefined,
	lang: "es" | "en",
): string | null {
	if (!cm || cm <= 0) return null;
	const m = (cm / 100).toFixed(2);
	return `${lang === "es" ? m.replace(".", ",") : m} m`;
}

export function weightLabel(kg: number | null | undefined): string | null {
	return kg && kg > 0 ? `${kg} kg` : null;
}

/**
 * Nombre corto para una carta: el apellido del `shortName` de la fuente (`L.
 * Messi` -> `Messi`); sin el, el nombre completo si es corto o su ultima palabra.
 */
export function displayName(
	name: string,
	shortName: string | null | undefined,
): string {
	const short = shortName?.replace(/^(?:\p{L}\.\s*)+/u, "").trim();
	if (short) return short;
	const full = name.trim();
	if (full.length <= 12) return full;
	return full.split(/\s+/).at(-1) ?? full;
}

/** Hasta esta cantidad de jugadores en total, los grupos del plantel movil arrancan abiertos. */
export const OPEN_ALL_MAX_PLAYERS = 12;

/** En movil, con un plantel chico se ve todo abierto; con uno grande, todo plegado. */
export function squadOpenByDefault(total: number): boolean {
	return total <= OPEN_ALL_MAX_PLAYERS;
}
