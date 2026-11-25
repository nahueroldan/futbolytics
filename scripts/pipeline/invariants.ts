import type { SourceSnapshot } from "./sources/types";

export interface InvariantResult {
	errors: string[];
	warnings: string[];
}

const REGULAR_PHASES = new Set(["apertura", "clausura"]);

/**
 * Invariantes post-normalizacion. Un error invalida el snapshot (no se escribe).
 * - 30 equipos distintos en cada fase de zonas presente.
 * - 2 zonas de 15 en las tablas de posiciones (si la fuente las trae).
 * - Ningun equipo dos veces en la misma fecha de una fase de zonas.
 * - Todo partido finished con score (lo garantiza el schema, se re-chequea).
 */
export function checkSnapshotInvariants(
	snapshot: SourceSnapshot,
	opts: { expectedTeams?: number } = {},
): InvariantResult {
	const expectedTeams = opts.expectedTeams ?? 30;
	const errors: string[] = [];
	const warnings: string[] = [];

	const teamsByPhase = new Map<string, Set<string>>();
	const seenByRound = new Map<string, Set<string>>();
	for (const f of snapshot.fixtures) {
		if (
			f.status === "finished" &&
			(f.homeScore === null || f.awayScore === null)
		)
			errors.push(`partido finished sin score: ${f.externalId}`);
		if (!f.phaseHint || !REGULAR_PHASES.has(f.phaseHint)) continue;
		const teams = teamsByPhase.get(f.phaseHint) ?? new Set();
		teams.add(f.homeTeamExtId).add(f.awayTeamExtId);
		teamsByPhase.set(f.phaseHint, teams);
		// Los postergados/cancelados no ocupan la fecha.
		if (f.status === "postponed" || f.status === "cancelled") continue;
		const key = `${f.phaseHint}#${f.round}`;
		const seen = seenByRound.get(key) ?? new Set();
		for (const t of [f.homeTeamExtId, f.awayTeamExtId]) {
			if (seen.has(t))
				errors.push(`equipo ${t} repetido en ${f.phaseHint} fecha ${f.round}`);
			seen.add(t);
		}
		seenByRound.set(key, seen);
	}
	for (const [phase, teams] of teamsByPhase)
		if (teams.size !== expectedTeams)
			errors.push(
				`fase ${phase}: ${teams.size} equipos distintos (se esperaban ${expectedTeams})`,
			);

	const groups = new Map<string, Map<string, Set<string>>>();
	for (const s of snapshot.standings) {
		const phase = s.phaseHint ?? "?";
		const byGroup = groups.get(phase) ?? new Map();
		const set = byGroup.get(s.group) ?? new Set();
		set.add(s.teamExtId);
		byGroup.set(s.group, set);
		groups.set(phase, byGroup);
	}
	for (const [phase, byGroup] of groups) {
		const sizes = [...byGroup.values()].map((s) => s.size);
		if (byGroup.size !== 2 || sizes.some((n) => n !== expectedTeams / 2))
			errors.push(
				`standings ${phase}: se esperaban 2 zonas de ${expectedTeams / 2}, hay ${[...byGroup.entries()].map(([g, s]) => `${g}=${s.size}`).join(", ")}`,
			);
	}
	return { errors, warnings };
}
