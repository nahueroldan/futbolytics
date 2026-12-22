import { cache } from "react";
import {
	DEFAULT_BRACKET_PHASES,
	DEFAULT_COMPETITION_KEY,
	getCompetitionByKey,
} from "@/lib/competitions";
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

/**
 * Ronda del cuadro (octavos = 1 ... final = 4) de un partido de una fase de copa.
 * Sin `stageOffsets` (Libertadores) la fase `final` va a la ronda 4 y el resto
 * conserva su ronda; con `stageOffsets` se suma el desplazamiento de la fase a
 * la ronda guardada (p. ej. `{ "dieciseisavos": -1 }`).
 */
export function cupBracketRound(
	phaseSlug: string,
	round: number,
	stageOffsets?: Record<string, number>,
): number {
	if (stageOffsets) return round + (stageOffsets[phaseSlug] ?? 0);
	return phaseSlug === "final" ? 4 : round;
}

/**
 * Partidos del cuadro de una competencia de copa (o de una division con
 * reducido), listos para `buildBracket`. Usa `bracketPhases` y `stageOffsets` de
 * la competencia; sin ellos: `eliminatorias` + `final` con la final en la ronda
 * 4 (Libertadores: ida y vuelta mas la final, que en la base tiene su propia
 * fecha 1). Las rondas previas no entran: se ven en el fixture.
 */
export async function getCupKnockoutMatches(compKey: string): Promise<Match[]> {
	const comp = getCompetitionByKey(compKey);
	const phases = comp?.bracketPhases ?? DEFAULT_BRACKET_PHASES;
	const offsets = comp?.stageOffsets;
	const all = await getSeasonMatches(compKey);
	return all
		.filter((m) => phases.includes(m.phaseSlug))
		.map((m) => ({
			...m,
			round: cupBracketRound(m.phaseSlug, m.round, offsets),
		}));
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
