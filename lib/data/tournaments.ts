import { cache } from "react";
import { DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import {
	TOURNAMENTS,
	type Tournament,
	tournamentOfPhase,
} from "@/lib/tournaments";
import { getSeasonMatches } from "./fixtures";
import { getSeasonContext } from "./season";
import type { Match } from "./types";

/** Torneo en curso: el de la ultima fase iniciada (por defecto el ultimo). */
export const getCurrentTournament = cache(
	async (compKey: string = DEFAULT_COMPETITION_KEY): Promise<Tournament> => {
		const ctx = await getSeasonContext(compKey);
		return (
			(ctx && tournamentOfPhase(ctx.currentPhase.slug)) ??
			TOURNAMENTS[TOURNAMENTS.length - 1]
		);
	},
);

/** Fases del cuadro de una copa, en orden: la final es una fase propia (partido unico). */
const CUP_KNOCKOUT_PHASES = ["eliminatorias", "final"];

/** Ronda del cuadro (octavos = 1 ... final = 4) de un partido de una fase de copa. */
export function cupBracketRound(phaseSlug: string, round: number): number {
	return phaseSlug === "final" ? 4 : round;
}

/**
 * Partidos del cuadro de una copa (octavos, cuartos y semifinales de ida y
 * vuelta, mas la final), listos para `buildBracket`: la ronda de la final se
 * lleva a 4 (en la base la fase `final` tiene su propia fecha 1). Las rondas
 * previas no entran: no forman parte del cuadro (se ven en el fixture).
 */
export async function getCupKnockoutMatches(compKey: string): Promise<Match[]> {
	const all = await getSeasonMatches(compKey);
	return all
		.filter((m) => CUP_KNOCKOUT_PHASES.includes(m.phaseSlug))
		.map((m) => ({ ...m, round: cupBracketRound(m.phaseSlug, m.round) }));
}

/** Partidos de los playoffs de un torneo. */
export async function getPlayoffMatches(
	torneo: Tournament,
	compKey: string = DEFAULT_COMPETITION_KEY,
): Promise<Match[]> {
	const all = await getSeasonMatches(compKey);
	return all.filter(
		(m) => m.phaseKind === "playoff" && m.phaseSlug === `${torneo}-playoffs`,
	);
}
