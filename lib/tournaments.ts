/** Torneos de la temporada: cada uno tiene fase de zonas y playoffs. */
export const TOURNAMENTS = ["apertura", "clausura"] as const;
export type Tournament = (typeof TOURNAMENTS)[number];

export function parseTournament(value: string | undefined): Tournament | null {
	return (TOURNAMENTS as readonly string[]).includes(value ?? "")
		? (value as Tournament)
		: null;
}

/** Torneo al que pertenece un slug de fase (`clausura-playoffs` -> `clausura`). */
export function tournamentOfPhase(slug: string): Tournament | null {
	return parseTournament(slug.replace(/-playoffs$/, ""));
}
