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

/** Partidos de la fase de zonas de un torneo (o de ambos si es null). */
export async function getZoneMatches(
	torneo: Tournament | null,
	compKey: string = DEFAULT_COMPETITION_KEY,
): Promise<Match[]> {
	const all = await getSeasonMatches(compKey);
	return all.filter(
		(m) =>
			m.phaseKind === "regular" && (torneo === null || m.phaseSlug === torneo),
	);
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
