import { AR_LIGA_PROFESIONAL } from "./profiles/ar-liga-profesional";
import type { CompetitionProfile, KnockoutPhaseParams } from "./profiles/types";
import type { NormalizedFixture, SourceSnapshot } from "./sources/types";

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
 * - Si el perfil declara `knockout`: ida y vuelta, penales y partido unico de las
 *   eliminatorias (ver `checkKnockoutInvariants`).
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
	for (const k of profile.invariants.knockout ?? [])
		checkKnockoutInvariants(snapshot.fixtures, k, errors, warnings);
	return { errors, warnings };
}

/** Goles de `team` en un partido (null si no hay score). */
function goalsOf(f: NormalizedFixture, team: string): number | null {
	const g = f.homeTeamExtId === team ? f.homeScore : f.awayScore;
	return g ?? null;
}

/**
 * Invariantes de una fase de eliminatorias (perfil `invariants.knockout`):
 * - Partido unico (`legs: 1`): sin `leg` ni `tieKey`, un solo partido por cruce; con
 *   tanda de penales el marcador debe estar empatado.
 * - Ida y vuelta (`legs: 2`): todo partido con `leg` 1 o 2 y `tieKey`; un cruce tiene
 *   como maximo 2 partidos, uno por pierna, con la localia invertida; solo la vuelta
 *   puede tener penales y solo si el global esta empatado.
 * - Un equipo juega un solo cruce por ronda y una ronda no pasa de los cruces
 *   esperados (`ties`); menos cruces es una ronda todavia incompleta (error solo
 *   por exceso).
 * - Aviso (no error: ESPN puede demorar la tanda): cruce terminado con global
 *   empatado y sin penales.
 */
export function checkKnockoutInvariants(
	fixtures: readonly NormalizedFixture[],
	params: KnockoutPhaseParams,
	errors: string[],
	warnings: string[],
): void {
	const { phase, legs, ties: tiesPerRound } = params;
	const rows = fixtures.filter((f) => f.phaseHint === phase);
	const byTie = new Map<string, NormalizedFixture[]>();
	for (const f of rows) {
		const where = `fase ${phase} partido ${f.externalId}`;
		if (f.round < 1 || f.round > tiesPerRound.length)
			errors.push(
				`${where}: ronda ${f.round} fuera de 1..${tiesPerRound.length}`,
			);
		if (legs === 1) {
			if (f.leg != null || f.tieKey != null)
				errors.push(`${where}: partido unico con leg o tieKey`);
		} else {
			if (f.leg !== 1 && f.leg !== 2)
				errors.push(`${where}: ida y vuelta sin leg 1 o 2`);
			if (!f.tieKey) errors.push(`${where}: ida y vuelta sin tieKey`);
		}
		const key = f.tieKey ?? `${f.round}:${f.homeTeamExtId}:${f.awayTeamExtId}`;
		byTie.set(key, [...(byTie.get(key) ?? []), f]);
	}

	const tiesByRound = new Map<number, Map<string, NormalizedFixture[]>>();
	for (const [key, list] of byTie) {
		const round = list[0].round;
		const m = tiesByRound.get(round) ?? new Map();
		m.set(key, list);
		tiesByRound.set(round, m);
	}
	for (const [round, ties] of tiesByRound) {
		const expected = tiesPerRound[round - 1];
		if (expected != null && ties.size > expected)
			errors.push(
				`fase ${phase} ronda ${round}: ${ties.size} cruces (maximo ${expected})`,
			);
		const owner = new Map<string, string>();
		for (const [key, list] of ties) {
			for (const f of list)
				for (const team of [f.homeTeamExtId, f.awayTeamExtId]) {
					const prev = owner.get(team);
					if (prev !== undefined && prev !== key)
						errors.push(
							`fase ${phase} ronda ${round}: equipo ${team} en dos cruces`,
						);
					owner.set(team, key);
				}
		}
	}

	for (const [key, list] of byTie) {
		const where = `fase ${phase} cruce ${key}`;
		if (legs === 1) {
			if (list.length > 1)
				errors.push(
					`${where}: ${list.length} partidos en un cruce de partido unico`,
				);
			const f = list[0];
			if (f.homePenalties != null && f.awayPenalties != null) {
				if (f.homeScore !== f.awayScore)
					errors.push(`${where}: penales con el marcador sin empatar`);
			} else if (
				f.status === "finished" &&
				f.homeScore !== null &&
				f.homeScore === f.awayScore
			)
				warnings.push(`${where}: terminado empatado y sin penales`);
			continue;
		}
		if (list.length > 2) {
			errors.push(`${where}: ${list.length} partidos (maximo 2: ida y vuelta)`);
			continue;
		}
		const [a, b] = [...list].sort((x, y) => (x.leg ?? 0) - (y.leg ?? 0));
		for (const f of list)
			if (f.leg === 1 && f.homePenalties != null)
				errors.push(`${where}: penales en la ida (${f.externalId})`);
		if (list.length === 2) {
			if (a.leg === b.leg) {
				errors.push(`${where}: dos partidos con la misma pierna (${a.leg})`);
				continue;
			}
			if (
				a.homeTeamExtId !== b.awayTeamExtId ||
				a.awayTeamExtId !== b.homeTeamExtId
			)
				errors.push(`${where}: la vuelta no invierte la localia de la ida`);
		}
		// Global y penales (solo cuando la vuelta ya termino y la ida tambien).
		const second = list.find((f) => f.leg === 2);
		const first = list.find((f) => f.leg === 1);
		if (!second || !first) continue;
		if (first.status !== "finished" || second.status !== "finished") continue;
		const t1 = second.homeTeamExtId;
		const t2 = second.awayTeamExtId;
		const g = (team: string) =>
			(goalsOf(first, team) ?? 0) + (goalsOf(second, team) ?? 0);
		const tied = g(t1) === g(t2);
		const hasPens =
			second.homePenalties != null && second.awayPenalties != null;
		if (hasPens && !tied)
			errors.push(`${where}: penales con el global sin empatar`);
		else if (!hasPens && tied)
			warnings.push(`${where}: global empatado y sin penales`);
	}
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
