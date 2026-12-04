import type { RosterSnapshot } from "./sources/espn-roster";

/** Tamano plausible de un plantel profesional (con juveniles y reserva en ESPN). */
export const DEFAULT_ROSTER_LIMITS = {
	minPlayers: 15,
	maxPlayers: 60,
} as const;

export interface RosterLimits {
	minPlayers: number;
	maxPlayers: number;
}

export interface RosterInvariantResult {
	errors: string[];
	warnings: string[];
}

/**
 * Invariantes de un plantel, post-normalizacion. Un error invalida SOLO ese
 * equipo (no se escribe nada de el y queda una incidencia):
 * - entre `minPlayers` y `maxPlayers` jugadores (un roster vacio o diezmado no
 *   puede pisar lo guardado: leeria a todo el plantel como bajas);
 * - ids de ESPN unicos;
 * - si la respuesta declara el id del equipo, debe ser el pedido.
 * Advertencias (no bloquean): sin arqueros.
 */
export function checkRosterInvariants(
	snapshot: RosterSnapshot,
	limits: RosterLimits = DEFAULT_ROSTER_LIMITS,
): RosterInvariantResult {
	const errors: string[] = [];
	const warnings: string[] = [];
	const n = snapshot.players.length;
	if (n < limits.minPlayers)
		errors.push(`${n} jugadores (minimo ${limits.minPlayers})`);
	if (n > limits.maxPlayers)
		errors.push(`${n} jugadores (maximo ${limits.maxPlayers})`);

	const seen = new Set<string>();
	const duplicated = new Set<string>();
	for (const p of snapshot.players) {
		if (seen.has(p.externalId)) duplicated.add(p.externalId);
		seen.add(p.externalId);
	}
	if (duplicated.size > 0)
		errors.push(`ids repetidos: ${[...duplicated].slice(0, 5).join(", ")}`);

	if (
		snapshot.payloadTeamExtId !== null &&
		snapshot.payloadTeamExtId !== snapshot.teamExtId
	)
		errors.push(
			`la respuesta es del equipo ${snapshot.payloadTeamExtId}, se pidio ${snapshot.teamExtId}`,
		);

	if (n > 0 && !snapshot.players.some((p) => p.position === "GK"))
		warnings.push("sin arqueros");
	return { errors, warnings };
}
