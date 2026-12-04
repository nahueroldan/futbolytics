import { AR_LIGA_PROFESIONAL } from "./profiles/ar-liga-profesional";
import type { CompetitionProfile } from "./profiles/types";
import type { SourceSnapshot } from "./sources/types";

export interface InvariantResult {
	errors: string[];
	warnings: string[];
}

/**
 * Invariantes post-normalizacion. Un error invalida el snapshot (no se escribe).
 * Los parametros vienen del perfil de la competencia (`profile.invariants`; por
 * defecto la Liga Profesional: 30 equipos, 16 fechas, 2 zonas de 15).
 * - N equipos distintos en cada fase de zonas presente.
 * - Z zonas de N/Z en las tablas de posiciones (si la fuente las trae).
 * - Ningun equipo dos veces en la misma fecha de una fase de zonas.
 * - Cada fecha de zonas tiene como maximo equipos/2 partidos y la fase no tiene
 *   mas fechas que `zoneRounds`; si la fase esta completa (equipos/2 x fechas
 *   partidos), cada fecha tiene exactamente equipos/2. Detecta fechas mal derivadas.
 * - Todo partido finished con score (lo garantiza el schema, se re-chequea).
 */
export function checkSnapshotInvariants(
	snapshot: SourceSnapshot,
	profile: CompetitionProfile = AR_LIGA_PROFESIONAL,
): InvariantResult {
	const {
		teams: expectedTeams,
		zoneRounds,
		zones: expectedZones,
	} = profile.invariants;
	const regularPhases = new Set(profile.invariants.regularPhases);
	const errors: string[] = [];
	const warnings: string[] = [];

	const teamsByPhase = new Map<string, Set<string>>();
	const seenByRound = new Map<string, Set<string>>();
	const matchesByRound = new Map<string, Map<number, number>>();
	const totalByPhase = new Map<string, number>();
	for (const f of snapshot.fixtures) {
		if (
			f.status === "finished" &&
			(f.homeScore === null || f.awayScore === null)
		)
			errors.push(`partido finished sin score: ${f.externalId}`);
		if (!f.phaseHint || !regularPhases.has(f.phaseHint)) continue;
		const teams = teamsByPhase.get(f.phaseHint) ?? new Set();
		teams.add(f.homeTeamExtId).add(f.awayTeamExtId);
		teamsByPhase.set(f.phaseHint, teams);
		const rounds = matchesByRound.get(f.phaseHint) ?? new Map<number, number>();
		rounds.set(f.round, (rounds.get(f.round) ?? 0) + 1);
		matchesByRound.set(f.phaseHint, rounds);
		totalByPhase.set(f.phaseHint, (totalByPhase.get(f.phaseHint) ?? 0) + 1);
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

	const perRound = expectedTeams / 2;
	for (const [phase, rounds] of matchesByRound) {
		if (rounds.size > zoneRounds)
			errors.push(
				`fase ${phase}: ${rounds.size} fechas (maximo ${zoneRounds}); fechas mal derivadas`,
			);
		const complete = (totalByPhase.get(phase) ?? 0) >= perRound * zoneRounds;
		for (const [round, n] of [...rounds].sort((a, b) => a[0] - b[0])) {
			if (n > perRound)
				errors.push(
					`fase ${phase} fecha ${round}: ${n} partidos (maximo ${perRound})`,
				);
			else if (complete && n !== perRound)
				errors.push(
					`fase ${phase} fecha ${round}: ${n} partidos (la fase esta completa: se esperaban ${perRound})`,
				);
		}
	}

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
		const zoneSize = expectedTeams / expectedZones;
		if (byGroup.size !== expectedZones || sizes.some((n) => n !== zoneSize))
			errors.push(
				`standings ${phase}: se esperaban ${expectedZones} zonas de ${zoneSize}, hay ${[...byGroup.entries()].map(([g, s]) => `${g}=${s.size}`).join(", ")}`,
			);
	}
	return { errors, warnings };
}

/**
 * Cobertura de mappings: cuantos partidos del snapshot tienen ambos equipos
 * resueltos por `source_mappings`. Un snapshot sin mappings (ej. todos los
 * `promiedosId` nulos) se escribiria vacio en silencio.
 */
export function mappableRatio(
	snapshot: Pick<SourceSnapshot, "fixtures">,
	mappedTeamExtIds: ReadonlySet<string>,
): { mappable: number; total: number; ratio: number } {
	const total = snapshot.fixtures.length;
	const mappable = snapshot.fixtures.filter(
		(f) =>
			mappedTeamExtIds.has(f.homeTeamExtId) &&
			mappedTeamExtIds.has(f.awayTeamExtId),
	).length;
	return { mappable, total, ratio: total === 0 ? 1 : mappable / total };
}
