import {
	leagueChampion,
	type Margin,
	marginOverSecond,
	type ZonePhaseProgress,
} from "@/lib/analytics/champion";
import type { StandingRow, TeamRef } from "@/lib/data/types";

/** Banner protagonista del inicio: el campeon de liga o, sin campeon, el lider anual. */
export interface HeroBanner {
	kind: "champion" | "annual";
	team: TeamRef;
	points: number;
	played: number;
	margin: Margin | null;
}

/** Lider de una zona (la fila en la posicion 1). */
export interface ZoneLeader {
	zone: string;
	team: TeamRef;
	points: number;
	played: number;
}

/**
 * Banner principal: con campeon de liga (art. 24.2, `leagueChampion`) es el
 * campeon; si no, el lider de la tabla anual. Sin filas anuales, null.
 */
export function heroBanner(
	phases: readonly ZonePhaseProgress[],
	annual: readonly StandingRow[],
): HeroBanner | null {
	const champion = leagueChampion(phases, annual);
	const row = champion
		? annual.find((r) => r.team.slug === champion.slug)
		: annual[0];
	if (!row) return null;
	return {
		kind: champion ? "champion" : "annual",
		team: row.team,
		points: row.points,
		played: row.played,
		margin: marginOverSecond(annual, row.team.slug),
	};
}

/** Lideres de zona en el orden de `zones`; una zona sin fila en la posicion 1 se omite. */
export function zoneLeaders(
	standings: readonly StandingRow[],
	zones: readonly string[],
): ZoneLeader[] {
	return zones.flatMap((zone) => {
		const lead = standings.find((r) => r.group === zone && r.position === 1);
		return lead
			? [{ zone, team: lead.team, points: lead.points, played: lead.played }]
			: [];
	});
}

/** Ancho relativo de una letra mayuscula de Archivo expandido muy pesado (en em). */
const NAME_EM_PER_CHAR = 0.8;

/**
 * Tamano (en cqw del banner) del nombre del club en Archivo expandido pesado.
 * El nombre puede partirse en dos renglones: se mide la linea mas larga
 * (la palabra mas larga o la mitad del texto). Sin pasarse de `max`.
 */
export function bannerNameSize(name: string, max: number, budget = 86): number {
	const text = name.trim();
	if (text.length === 0) return max;
	const longestWord = Math.max(...text.split(/\s+/).map((w) => w.length));
	const line =
		text.length > 11 ? Math.max(longestWord, text.length / 2) : text.length;
	const size = budget / (line * NAME_EM_PER_CHAR);
	return Math.round(Math.min(max, size) * 100) / 100;
}

/**
 * Tamano (en cqw) del nombre en el frente de la carta movil: una o dos lineas
 * como maximo. El banner principal es ancho (todo el ancho de la pantalla) y
 * el de zona va en media columna, por eso el tope cambia.
 */
export function bannerNameSizeMobile(name: string, hero: boolean): number {
	return bannerNameSize(name, hero ? 6.2 : 9, hero ? 86 : 70);
}

/** Datos de la carta "Mi equipo" del inicio (un equipo, serializable al cliente). */
export interface FavoriteStats {
	team: TeamRef;
	/** Zona del torneo en curso y posicion en ella; null si no esta en una zona. */
	zone: { name: string; position: number } | null;
	/** Posicion en la tabla anual; null si no figura. */
	annualPosition: number | null;
	points: number;
	played: number;
	won: number;
	drawn: number;
	lost: number;
	goalsFor: number;
	goalsAgainst: number;
}

/**
 * Datos de la carta del favorito para cada equipo con fila (el favorito vive en
 * el navegador, asi que la pagina, estatica, lleva el mapa de todos). Puntos y
 * partidos salen de la fila de zona (el torneo en curso) y, sin ella, de la
 * anual. Equipo sin ninguna fila: no figura.
 */
export function favoriteStats(
	zones: readonly StandingRow[],
	annual: readonly StandingRow[],
): Record<string, FavoriteStats> {
	const out: Record<string, FavoriteStats> = {};
	for (const row of [...annual, ...zones]) {
		const zoneRow = zones.find((r) => r.team.slug === row.team.slug);
		const annualRow = annual.find((r) => r.team.slug === row.team.slug);
		const src = zoneRow ?? annualRow;
		if (!src || out[row.team.slug]) continue;
		out[row.team.slug] = {
			team: src.team,
			zone:
				zoneRow?.group != null
					? { name: zoneRow.group, position: zoneRow.position }
					: null,
			annualPosition: annualRow?.position ?? null,
			points: src.points,
			played: src.played,
			won: src.won,
			drawn: src.drawn,
			lost: src.lost,
			goalsFor: src.goalsFor,
			goalsAgainst: src.goalsAgainst,
		};
	}
	return out;
}
