import type { TeamLineup } from "./sources/espn-lineup";
import { isCoherentFormation, parseFormation } from "./sources/lineup-maps";

export const STARTERS_PER_TEAM = 11;

export interface LineupInvariantResult {
	errors: string[];
	warnings: string[];
}

/**
 * Invariantes de la alineacion de UN equipo en UN partido, post-normalizacion.
 * Un error invalida SOLO ese equipo (no se escribe nada y queda una incidencia):
 * - sin problemas de forma (jugadores sin id/nombre, equipo sin id);
 * - exactamente 11 titulares con `formation_place` unicos 1..11;
 * - ningun jugador repetido;
 * - formacion presente, con formato valido y coherente (suma 10 de campo).
 * Advertencia (no bloquea): sin arquero titular.
 */
export function checkLineupInvariants(team: TeamLineup): LineupInvariantResult {
	const errors: string[] = [...team.issues];
	const warnings: string[] = [];

	const starters = team.players.filter((p) => p.isStarter);
	if (starters.length !== STARTERS_PER_TEAM)
		errors.push(
			`${starters.length} titulares (se esperan ${STARTERS_PER_TEAM})`,
		);

	const places = starters.map((p) => p.formationPlace);
	const valid = places.filter(
		(n): n is number => n !== null && Number.isInteger(n) && n >= 1 && n <= 11,
	);
	if (valid.length !== places.length)
		errors.push("titulares con formation_place fuera de 1..11 o ausente");
	if (new Set(valid).size !== valid.length)
		errors.push("formation_place repetido entre titulares");

	const seen = new Set<string>();
	const repeated = new Set<string>();
	for (const p of team.players) {
		if (seen.has(p.externalId)) repeated.add(p.externalId);
		seen.add(p.externalId);
	}
	if (repeated.size > 0)
		errors.push(`jugadores repetidos: ${[...repeated].slice(0, 5).join(", ")}`);

	if (team.formation === null) errors.push("sin formacion");
	else if (parseFormation(team.formation) === null)
		errors.push(`formacion con formato invalido: ${team.formation}`);
	else if (!isCoherentFormation(team.formation))
		errors.push(
			`formacion incoherente (no suma 10 de campo): ${team.formation}`,
		);

	if (starters.length > 0 && !starters.some((p) => p.positionGroup === "GK"))
		warnings.push("sin arquero titular");
	return { errors, warnings };
}
