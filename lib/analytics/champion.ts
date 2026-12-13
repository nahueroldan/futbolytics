import type { StandingRow, TeamRef } from "@/lib/data/types";
import type { Bracket, BracketMatch } from "./bracket";
import { isPlayed } from "./matches";

/**
 * Reglamento de Torneos 2026, art. 24.2: el primero de la Tabla General (puntos
 * de las fases de zonas de Apertura y Clausura) al terminar ambas fases es
 * "Campeon de Liga". Son dos fases de zonas con `counts_for_annual`.
 */
export const ZONE_PHASES_REQUIRED = 2;

/** Avance de una fase de zonas: partidos totales y finished. */
export interface ZonePhaseProgress {
	slug: string;
	total: number;
	finished: number;
}

/** Ambas fases de zonas existen con partidos y todos estan finished. */
export function zonePhasesComplete(
	phases: readonly ZonePhaseProgress[],
	required = ZONE_PHASES_REQUIRED,
): boolean {
	return (
		phases.length >= required &&
		phases.every((p) => p.total > 0 && p.finished === p.total)
	);
}

/**
 * Campeon de Liga: el primero de la tabla anual, solo si ambas fases de zonas
 * terminaron y esta solo en la cima (`tie_unresolved` false y ninguna otra fila
 * en la posicion 1; un empate sin resolver no se corona). Si no, null.
 */
export function leagueChampion(
	phases: readonly ZonePhaseProgress[],
	annual: readonly StandingRow[],
): TeamRef | null {
	if (!zonePhasesComplete(phases)) return null;
	const top = annual.filter((r) => r.position === 1);
	if (top.length !== 1 || top[0].tieUnresolved) return null;
	return top[0].team;
}

/** Diferencia de puntos con el segundo y quien es (el mejor de los demas equipos de la tabla anual). */
export interface Margin {
	diff: number;
	rival: TeamRef;
}

/**
 * Ventaja de un equipo sobre el segundo de la tabla anual, calculada de las
 * filas: sus puntos menos los del mejor de los demas. Con empate de puntos en
 * el segundo puesto se queda con el primero de la lista. Sin otro equipo en la
 * tabla (o sin el equipo) devuelve null.
 */
export function marginOverSecond(
	annual: readonly StandingRow[],
	teamSlug: string,
): Margin | null {
	const own = annual.find((r) => r.team.slug === teamSlug);
	if (!own) return null;
	let second: StandingRow | null = null;
	for (const r of annual) {
		if (r.team.slug === teamSlug) continue;
		if (!second || r.points > second.points) second = r;
	}
	return second
		? { diff: own.points - second.points, rival: second.team }
		: null;
}

/** Campeon de un torneo (Apertura o Clausura): el ganador de la final de playoffs. */
export interface TournamentChampion {
	team: TeamRef;
	/** El finalista que perdio. */
	rival: TeamRef;
	/** Goles de la final (el global si fue ida y vuelta) del campeon y del rival. */
	goalsFor: number;
	goalsAgainst: number;
	/** Tanda de penales (campeon, rival); null si la final no se definio asi. */
	penalties: { for: number; against: number } | null;
}

/**
 * Campeon del torneo: el ganador de la final del cuadro, solo si la final ya se
 * jugo (`finished` con marcador) y quedo decidida por goles, global o penales.
 * Sin final cargada, final por jugar, o empate sin tanda guardada (el cruce
 * queda `unconfirmed`), devuelve null: no se corona a nadie sin certeza. Pura:
 * usa la misma decision de avance que las llaves (`decideAdvance`).
 */
export function tournamentChampion<
	M extends BracketMatch & { home: TeamRef; away: TeamRef },
>(bracket: Bracket<M>): TournamentChampion | null {
	const last = bracket.rounds.at(-1);
	if (last?.stage !== "final") return null;
	const node = last.nodes[0];
	const m = node?.match;
	if (!m || !isPlayed(m)) return null;
	const { teamId, basis } = node.advance;
	if (!teamId || !["score", "aggregate", "penalties"].includes(basis))
		return null;
	const homeWon = teamId === m.homeId;
	const team = homeWon ? m.home : m.away;
	const rival = homeWon ? m.away : m.home;
	const total = node.tie?.aggregate;
	const rivalId = homeWon ? m.awayId : m.homeId;
	const [goalsFor, goalsAgainst] = total
		? [total[teamId] ?? 0, total[rivalId] ?? 0]
		: homeWon
			? [m.homeScore as number, m.awayScore as number]
			: [m.awayScore as number, m.homeScore as number];
	const [pf, pa] = homeWon
		? [m.homePenalties, m.awayPenalties]
		: [m.awayPenalties, m.homePenalties];
	return {
		team,
		rival,
		goalsFor,
		goalsAgainst,
		penalties:
			basis === "penalties" && pf != null && pa != null
				? { for: pf, against: pa }
				: null,
	};
}
