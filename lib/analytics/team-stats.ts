/**
 * Rankings de equipos calculados solo con marcadores de partidos terminados
 * (goles, victorias, locales y visitantes). No hay estadisticas de juego
 * (posesion, corners, tarjetas): la base no las guarda.
 */
import { isPlayed, type MatchLite } from "./matches";

export interface TeamStatRow {
	teamId: string;
	played: number;
	goalsFor: number;
	goalsAgainst: number;
	goalDifference: number;
	/** Partidos en los que no recibio gol. */
	cleanSheets: number;
	/** Partidos sin ganar: empatados mas perdidos. */
	winless: number;
	homePlayed: number;
	awayPlayed: number;
	homePoints: number;
	awayPoints: number;
	/** Promedios; null si no hay partidos para calcularlos. */
	gfPerGame: number | null;
	gaPerGame: number | null;
	homePpg: number | null;
	awayPpg: number | null;
}

export type StatMetric =
	| "gfPerGame"
	| "gaPerGame"
	| "cleanSheets"
	| "winless"
	| "homePpg"
	| "awayPpg"
	| "goalDifference";

/** Sentido en que un valor es mejor: mayor o menor. */
export const METRIC_BETTER: Record<StatMetric, "high" | "low"> = {
	gfPerGame: "high",
	gaPerGame: "low",
	cleanSheets: "high",
	winless: "low",
	homePpg: "high",
	awayPpg: "high",
	goalDifference: "high",
};

export const METRICS = Object.keys(METRIC_BETTER) as StatMetric[];

const div = (a: number, b: number): number | null => (b > 0 ? a / b : null);

/** Una fila por equipo de `teamIds` (tambien los que no jugaron). */
export function computeTeamStats(
	matches: MatchLite[],
	teamIds: string[],
): TeamStatRow[] {
	const rows = new Map<string, TeamStatRow>(
		teamIds.map((id) => [
			id,
			{
				teamId: id,
				played: 0,
				goalsFor: 0,
				goalsAgainst: 0,
				goalDifference: 0,
				cleanSheets: 0,
				winless: 0,
				homePlayed: 0,
				awayPlayed: 0,
				homePoints: 0,
				awayPoints: 0,
				gfPerGame: null,
				gaPerGame: null,
				homePpg: null,
				awayPpg: null,
			},
		]),
	);

	for (const m of matches) {
		if (!isPlayed(m)) continue;
		const hs = m.homeScore as number;
		const as = m.awayScore as number;
		for (const side of ["home", "away"] as const) {
			const row = rows.get(side === "home" ? m.homeId : m.awayId);
			if (!row) continue;
			const gf = side === "home" ? hs : as;
			const ga = side === "home" ? as : hs;
			const points = gf > ga ? 3 : gf === ga ? 1 : 0;
			row.played += 1;
			row.goalsFor += gf;
			row.goalsAgainst += ga;
			if (ga === 0) row.cleanSheets += 1;
			if (gf <= ga) row.winless += 1;
			if (side === "home") {
				row.homePlayed += 1;
				row.homePoints += points;
			} else {
				row.awayPlayed += 1;
				row.awayPoints += points;
			}
		}
	}

	for (const r of rows.values()) {
		r.goalDifference = r.goalsFor - r.goalsAgainst;
		r.gfPerGame = div(r.goalsFor, r.played);
		r.gaPerGame = div(r.goalsAgainst, r.played);
		r.homePpg = div(r.homePoints, r.homePlayed);
		r.awayPpg = div(r.awayPoints, r.awayPlayed);
	}
	return [...rows.values()];
}

export interface RankedStat {
	row: TeamStatRow;
	/** 1 = mejor. Empates comparten puesto (1, 2, 2, 4). null = sin dato. */
	rank: number | null;
}

/** Orden de mejor a peor segun `metric`; sin dato al final. Desempata por diferencia de gol y por id. */
export function rankTeams(
	rows: TeamStatRow[],
	metric: StatMetric,
): RankedStat[] {
	const sign = METRIC_BETTER[metric] === "high" ? -1 : 1;
	const value = (r: TeamStatRow) => r[metric];
	const sorted = [...rows].sort((a, b) => {
		const va = value(a);
		const vb = value(b);
		if (va === null || vb === null) {
			if (va === vb) return a.teamId < b.teamId ? -1 : 1;
			return va === null ? 1 : -1;
		}
		if (va !== vb) return sign * (va - vb);
		if (a.goalDifference !== b.goalDifference)
			return b.goalDifference - a.goalDifference;
		return a.teamId < b.teamId ? -1 : a.teamId > b.teamId ? 1 : 0;
	});
	let prev: number | null = null;
	let prevRank = 0;
	return sorted.map((row, i) => {
		const v = value(row);
		if (v === null) return { row, rank: null };
		const rank = v === prev ? prevRank : i + 1;
		prev = v;
		prevRank = rank;
		return { row, rank };
	});
}
