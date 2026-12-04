import type { PoolClient } from "pg";
import type { NormalizedFixture, SourceSnapshot } from "./sources/types";

/**
 * - primary: crea y actualiza partidos (fuente primaria).
 * - update-only: actualiza partidos que ya existen (fecha, horario, estado y
 *   score) pero no crea nuevos (fuente de respaldo).
 * - verify-only: no modifica partidos; compara y registra conflictos.
 */
export type WritePolicy = "primary" | "update-only" | "verify-only";

export interface WriteOptions {
	policy: WritePolicy;
	seasonYear: number;
	/** `leagues.id` de la competencia: todas las lecturas y escrituras se acotan a ella. */
	leagueId: string;
}

export interface WriteResult {
	inserted: number;
	updated: number;
	unchanged: number;
	/** Partidos nuevos no creados por la politica update-only. */
	skippedNew: number;
	/** Partidos omitidos por equipo sin mapping o fase desconocida. */
	skippedInvalid: number;
	conflicts: number;
	mappingsWritten: number;
	groupsWritten: number;
	warnings: string[];
}

interface ExistingFixture {
	id: string;
	phase_id: string;
	home_team_id: string;
	away_team_id: string;
	match_date: Date;
	round: number;
	status: string;
	home_score: number | null;
	away_score: number | null;
	home_penalties: number | null;
	away_penalties: number | null;
	leg: number | null;
	tie_key: string | null;
	has_map: boolean;
}

/** Cambios a aplicar a un partido existente. */
interface FixtureUpdate {
	id: string;
	home_team_id: string;
	away_team_id: string;
	date: string;
	round: number;
	status: string;
	home: number | null;
	away: number | null;
	home_penalties: number | null;
	away_penalties: number | null;
	leg: number | null;
	tie_key: string | null;
}

const key = (phase: string, home: string, away: string) =>
	`${phase}|${home}|${away}`;
const MAX_LISTED = 10;

/** Penales a insertar de un partido nuevo (solo jugado o en juego y de ambos equipos). */
function insertPens(f: NormalizedFixture): [number, number] | null {
	const played = f.status === "finished" || f.status === "live";
	return played && f.homePenalties != null && f.awayPenalties != null
		? [f.homePenalties, f.awayPenalties]
		: null;
}

/** Registra (o refresca) una incidencia abierta de calidad de datos. */
export async function recordIssue(
	client: PoolClient,
	issue: {
		leagueId: string;
		kind: string;
		entityType: string;
		entityId: string;
		source: string;
		details: unknown;
	},
): Promise<void> {
	const { rowCount } = await client.query(
		`UPDATE data_quality_issues
		    SET last_seen = now(), details = $5::jsonb
		  WHERE kind = $1 AND entity_type = $2 AND entity_id = $3 AND source = $4
		    AND league_id = $6 AND resolved_at IS NULL`,
		[
			issue.kind,
			issue.entityType,
			issue.entityId,
			issue.source,
			JSON.stringify(issue.details),
			issue.leagueId,
		],
	);
	if (rowCount === 0) {
		await client.query(
			`INSERT INTO data_quality_issues (kind, entity_type, entity_id, source, details, league_id)
			 VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
			[
				issue.kind,
				issue.entityType,
				issue.entityId,
				issue.source,
				JSON.stringify(issue.details),
				issue.leagueId,
			],
		);
	}
}

/**
 * Aplica un snapshot ya validado. Se ejecuta dentro de la transaccion que abre
 * el llamador: no hace fetch y no captura errores SQL (cualquier fallo aborta).
 */
export async function applySnapshot(
	client: PoolClient,
	snapshot: SourceSnapshot,
	opts: WriteOptions,
): Promise<WriteResult> {
	const source = snapshot.source;
	const result: WriteResult = {
		inserted: 0,
		updated: 0,
		unchanged: 0,
		skippedNew: 0,
		skippedInvalid: 0,
		conflicts: 0,
		mappingsWritten: 0,
		groupsWritten: 0,
		warnings: [],
	};

	const season = await client.query(
		`SELECT id FROM seasons WHERE league_id = $1 AND year_start = $2`,
		[opts.leagueId, opts.seasonYear],
	);
	if (season.rowCount === 0)
		throw new Error(
			`no existe la temporada ${opts.seasonYear} (correr db:seed)`,
		);
	const seasonId = season.rows[0].id as string;

	const phaseRows = (
		await client.query(
			`SELECT slug, id, legs FROM season_phases WHERE season_id = $1`,
			[seasonId],
		)
	).rows as Array<{ slug: string; id: string; legs: number | null }>;
	const phases = new Map<string, string>(phaseRows.map((r) => [r.slug, r.id]));
	// Fases de ida y vuelta: el mismo par se repite con localia invertida.
	const twoLegPhases = new Set(
		phaseRows.filter((r) => r.legs === 2).map((r) => r.id),
	);
	const teams = new Map<string, string>(
		(
			await client.query(
				`SELECT external_id, internal_id FROM source_mappings WHERE source = $1 AND entity_type = 'team'`,
				[source],
			)
		).rows.map((r) => [r.external_id as string, r.internal_id as string]),
	);

	// Equipos que ahora tienen mapping: cerrar sus incidencias unmapped_team.
	if (opts.policy !== "verify-only" && teams.size > 0) {
		await client.query(
			`UPDATE data_quality_issues SET resolved_at = now()
			  WHERE kind = 'unmapped_team' AND source = $1 AND resolved_at IS NULL
			    AND league_id = $3 AND entity_id = ANY($2::text[])`,
			[source, [...teams.keys()].map((k) => `${source}:${k}`), opts.leagueId],
		);
	}

	const existingRows = (
		await client.query(
			`SELECT f.id, f.phase_id, f.home_team_id, f.away_team_id, f.match_date, f.round, f.status,
			        f.home_score, f.away_score,
			        f.home_penalties, f.away_penalties, f.leg, f.tie_key,
			        EXISTS (SELECT 1 FROM source_mappings sm
			                 WHERE sm.source = $2 AND sm.entity_type = 'fixture' AND sm.internal_id = f.id) AS has_map
			   FROM fixtures f WHERE f.season_id = $1`,
			[seasonId, source],
		)
	).rows as ExistingFixture[];
	const existing = new Map(
		existingRows.map((e) => [
			key(e.phase_id, e.home_team_id, e.away_team_id),
			e,
		]),
	);
	const existingById = new Map(existingRows.map((e) => [e.id, e]));
	// Identidad primero por el mapping de la fuente (externalId -> partido), recien
	// despues por (fase, local, visitante): una inversion de localia no duplica.
	const fixtureByExt = new Map<string, string>(
		(
			await client.query(
				`SELECT external_id, internal_id FROM source_mappings WHERE source = $1 AND entity_type = 'fixture'`,
				[source],
			)
		).rows.map((r) => [r.external_id as string, r.internal_id as string]),
	);
	const claimed = new Set<string>();

	const unmapped = new Map<string, string[]>();
	const kickoffMismatches: string[] = [];
	const seenKeys = new Set<string>();
	const toInsert: Array<{
		f: NormalizedFixture;
		phaseId: string;
		home: string;
		away: string;
	}> = [];
	const toUpdate: FixtureUpdate[] = [];
	const mappings: Array<{ extId: string; fixtureId: string }> = [];
	const insertedKeyToExt = new Map<string, string>();

	for (const f of snapshot.fixtures) {
		const phaseId = f.phaseHint ? phases.get(f.phaseHint) : undefined;
		if (!phaseId) {
			result.skippedInvalid++;
			result.warnings.push(
				`fase desconocida "${f.phaseHint}" (partido ${f.externalId}), omitido`,
			);
			continue;
		}
		const home = teams.get(f.homeTeamExtId);
		const away = teams.get(f.awayTeamExtId);
		if (!home || !away) {
			for (const [ext, id] of [
				[f.homeTeamExtId, home],
				[f.awayTeamExtId, away],
			] as const) {
				if (!id)
					unmapped.set(ext, [...(unmapped.get(ext) ?? []), f.externalId]);
			}
			result.skippedInvalid++;
			continue;
		}
		const k = key(phaseId, home, away);
		if (seenKeys.has(k)) {
			result.warnings.push(
				`partido duplicado en la fuente (${f.phaseHint} ${f.homeTeamExtId}-${f.awayTeamExtId}, id ${f.externalId}), se ignora`,
			);
			result.skippedInvalid++;
			continue;
		}
		seenKeys.add(k);

		const mappedId = fixtureByExt.get(f.externalId);
		const mapped = mappedId ? existingById.get(mappedId) : undefined;
		// El mapping solo vale si apunta a un partido de la misma fase. En fases de
		// ida y vuelta tampoco se acepta una localia invertida: el partido "invertido"
		// del mismo par es la otra pierna, no una correccion de localia.
		const mappingUsable =
			mapped !== undefined &&
			mapped.phase_id === phaseId &&
			(!twoLegPhases.has(phaseId) ||
				(mapped.home_team_id === home && mapped.away_team_id === away));
		const cur = mappingUsable ? mapped : existing.get(k);
		const kickoffMs = Date.parse(f.kickoffUtc);
		if (!cur) {
			if (opts.policy === "primary") {
				toInsert.push({ f, phaseId, home, away });
				insertedKeyToExt.set(k, f.externalId);
			} else result.skippedNew++;
			continue;
		}
		if (claimed.has(cur.id)) {
			result.warnings.push(
				`dos partidos de la fuente apuntan al mismo registro (${f.externalId}), se ignora`,
			);
			result.skippedInvalid++;
			continue;
		}
		claimed.add(cur.id);

		const prevHome = cur.home_team_id;
		const prevAway = cur.away_team_id;
		const inverted = prevHome !== home || prevAway !== away;
		if (inverted) {
			if (opts.policy === "verify-only") {
				result.conflicts++;
				await recordIssue(client, {
					leagueId: opts.leagueId,
					kind: "orientation_conflict",
					entityType: "fixture",
					entityId: cur.id,
					source,
					details: {
						phase: f.phaseHint,
						db: { home: cur.home_team_id, away: cur.away_team_id },
						incoming: { home, away },
					},
				});
				continue;
			}
			// La nueva clave (fase, local, visitante) no puede estar ocupada por otro partido.
			const occupant = existing.get(k);
			if (occupant && occupant.id !== cur.id) {
				result.conflicts++;
				result.warnings.push(
					`localia invertida en ${f.externalId} choca con otro partido (${occupant.id}), se omite`,
				);
				await recordIssue(client, {
					leagueId: opts.leagueId,
					kind: "identity_conflict",
					entityType: "fixture",
					entityId: cur.id,
					source,
					details: { externalId: f.externalId, occupant: occupant.id },
				});
				continue;
			}
			existing.delete(key(cur.phase_id, cur.home_team_id, cur.away_team_id));
			cur.home_team_id = home;
			cur.away_team_id = away;
			existing.set(k, cur);
		}

		if (
			opts.policy === "verify-only" &&
			Math.abs(cur.match_date.getTime() - kickoffMs) >= 60_000
		)
			kickoffMismatches.push(
				`${f.externalId}: db=${cur.match_date.toISOString()} ${source}=${f.kickoffUtc}`,
			);

		const bothFinished = cur.status === "finished" && f.status === "finished";
		const scoresDiffer =
			cur.home_score !== f.homeScore || cur.away_score !== f.awayScore;
		if (
			bothFinished &&
			scoresDiffer &&
			(opts.policy === "verify-only" || !cur.has_map)
		) {
			// Otra fuente ya cerro este partido con otro resultado: no se sobrescribe.
			result.conflicts++;
			await recordIssue(client, {
				leagueId: opts.leagueId,
				kind: "score_conflict",
				entityType: "fixture",
				entityId: cur.id,
				source,
				details: {
					phase: f.phaseHint,
					home: f.homeTeamExtId,
					away: f.awayTeamExtId,
					db: { home: cur.home_score, away: cur.away_score },
					incoming: { home: f.homeScore, away: f.awayScore },
				},
			});
			continue;
		}
		if (opts.policy === "verify-only") continue;

		mappings.push({ extId: f.externalId, fixtureId: cur.id });

		// Un partido finished nunca vuelve a otro estado.
		if (cur.status === "finished" && f.status !== "finished") {
			result.unchanged++;
			continue;
		}
		const hasScore = f.status === "finished" || f.status === "live";
		// primary y update-only corrigen horario y fecha (reprogramaciones); update-only no crea.
		// Penales, ida/vuelta y clave del cruce: lo que la fuente no informa no
		// borra lo guardado (Promiedos no trae penales ni `leg`).
		const incomingPens =
			hasScore && f.homePenalties != null && f.awayPenalties != null;
		const next = {
			home_team_id: home,
			away_team_id: away,
			date: f.kickoffUtc,
			round: f.round,
			status: f.status,
			home: hasScore ? f.homeScore : null,
			away: hasScore ? f.awayScore : null,
			home_penalties: incomingPens
				? (f.homePenalties as number)
				: cur.home_penalties,
			away_penalties: incomingPens
				? (f.awayPenalties as number)
				: cur.away_penalties,
			leg: f.leg ?? cur.leg,
			tie_key: f.tieKey ?? cur.tie_key,
		};
		const changed =
			inverted ||
			next.home_penalties !== cur.home_penalties ||
			next.away_penalties !== cur.away_penalties ||
			next.leg !== cur.leg ||
			next.tie_key !== cur.tie_key ||
			Date.parse(next.date) !== cur.match_date.getTime() ||
			next.round !== cur.round ||
			next.status !== cur.status ||
			next.home !== cur.home_score ||
			next.away !== cur.away_score;
		if (changed) toUpdate.push({ id: cur.id, ...next });
		else result.unchanged++;
	}

	for (const [ext, fixtures] of unmapped) {
		result.warnings.push(
			`equipo sin mapping ${source}:${ext}; ${fixtures.length} partido(s) omitidos`,
		);
		if (opts.policy !== "verify-only")
			await recordIssue(client, {
				leagueId: opts.leagueId,
				kind: "unmapped_team",
				entityType: "team",
				entityId: `${source}:${ext}`,
				source,
				details: {
					externalId: ext,
					fixtures: fixtures.slice(0, 20),
					count: fixtures.length,
				},
			});
	}
	// Duplicados que la fuente publico (p. ej. postergado reprogramado con id
	// nuevo) y que se descartaron al normalizar: incidencia informativa, no
	// bloquea ni cuenta como conflicto. Se cierra sola cuando la fuente deja de
	// publicar el duplicado.
	const duplicateIds: string[] = [];
	for (const d of snapshot.duplicates ?? []) {
		const entityId = `${source}:${d.discarded.externalId}`;
		duplicateIds.push(entityId);
		await recordIssue(client, {
			leagueId: opts.leagueId,
			kind: "duplicate_fixture_discarded",
			entityType: "fixture",
			entityId,
			source,
			details: {
				phase: d.phaseHint,
				home: d.homeTeamExtId,
				away: d.awayTeamExtId,
				kept: d.kept,
				discarded: d.discarded,
			},
		});
	}
	if (snapshot.duplicates !== undefined)
		await client.query(
			`UPDATE data_quality_issues SET resolved_at = now()
			  WHERE kind = 'duplicate_fixture_discarded' AND source = $1
			    AND league_id = $2 AND resolved_at IS NULL
			    AND NOT (entity_id = ANY($3::text[]))`,
			[source, opts.leagueId, duplicateIds],
		);
	if (kickoffMismatches.length)
		result.warnings.push(
			`kickoff distinto al guardado en ${kickoffMismatches.length} partido(s): ${kickoffMismatches.slice(0, MAX_LISTED).join("; ")}`,
		);
	if (opts.policy === "verify-only") return result;

	if (toInsert.length) {
		const { rows } = await client.query(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id, match_date, round, status, home_score, away_score,
			                       home_penalties, away_penalties, leg, tie_key)
			 SELECT $1::uuid, * FROM unnest($2::uuid[], $3::uuid[], $4::uuid[], $5::timestamptz[], $6::int[], $7::text[], $8::int[], $9::int[],
			                                $10::smallint[], $11::smallint[], $12::smallint[], $13::text[])
			 RETURNING id, phase_id, home_team_id, away_team_id`,
			[
				seasonId,
				toInsert.map((t) => t.phaseId),
				toInsert.map((t) => t.home),
				toInsert.map((t) => t.away),
				toInsert.map((t) => t.f.kickoffUtc),
				toInsert.map((t) => t.f.round),
				toInsert.map((t) => t.f.status),
				toInsert.map((t) =>
					t.f.status === "finished" || t.f.status === "live"
						? t.f.homeScore
						: null,
				),
				toInsert.map((t) =>
					t.f.status === "finished" || t.f.status === "live"
						? t.f.awayScore
						: null,
				),
				toInsert.map((t) => insertPens(t.f)?.[0] ?? null),
				toInsert.map((t) => insertPens(t.f)?.[1] ?? null),
				toInsert.map((t) => t.f.leg ?? null),
				toInsert.map((t) => t.f.tieKey ?? null),
			],
		);
		result.inserted = rows.length;
		for (const r of rows) {
			const ext = insertedKeyToExt.get(
				key(r.phase_id, r.home_team_id, r.away_team_id),
			);
			if (ext) mappings.push({ extId: ext, fixtureId: r.id });
		}
	}

	if (toUpdate.length) {
		await client.query(
			`UPDATE fixtures f
			    SET home_team_id = u.ht, away_team_id = u.at, match_date = u.d, round = u.r,
			        status = u.s, home_score = u.h, away_score = u.a,
			        home_penalties = u.hp, away_penalties = u.ap, leg = u.l, tie_key = u.tk
			   FROM unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::timestamptz[], $5::int[], $6::text[], $7::int[], $8::int[],
			               $9::smallint[], $10::smallint[], $11::smallint[], $12::text[])
			        AS u(id, ht, at, d, r, s, h, a, hp, ap, l, tk)
			  WHERE f.id = u.id`,
			[
				toUpdate.map((u) => u.id),
				toUpdate.map((u) => u.home_team_id),
				toUpdate.map((u) => u.away_team_id),
				toUpdate.map((u) => u.date),
				toUpdate.map((u) => u.round),
				toUpdate.map((u) => u.status),
				toUpdate.map((u) => u.home),
				toUpdate.map((u) => u.away),
				toUpdate.map((u) => u.home_penalties),
				toUpdate.map((u) => u.away_penalties),
				toUpdate.map((u) => u.leg),
				toUpdate.map((u) => u.tie_key),
			],
		);
		result.updated = toUpdate.length;
	}

	// Participantes de la temporada: ambos equipos de cada partido escrito.
	const participants = new Set<string>();
	for (const t of toInsert) participants.add(t.home).add(t.away);
	for (const u of toUpdate)
		participants.add(u.home_team_id).add(u.away_team_id);
	if (participants.size > 0) {
		await client.query(
			`INSERT INTO season_teams (season_id, team_id)
			 SELECT $1::uuid, * FROM unnest($2::uuid[])
			 ON CONFLICT (season_id, team_id) DO NOTHING`,
			[seasonId, [...participants]],
		);
	}

	if (mappings.length) {
		const res = await client.query(
			`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
			 SELECT $1, 'fixture', * FROM unnest($2::text[], $3::uuid[])
			 ON CONFLICT (source, entity_type, external_id)
			 DO UPDATE SET internal_id = EXCLUDED.internal_id
			 WHERE source_mappings.internal_id <> EXCLUDED.internal_id`,
			[source, mappings.map((m) => m.extId), mappings.map((m) => m.fixtureId)],
		);
		result.mappingsWritten = res.rowCount ?? 0;
	}

	if (opts.policy === "primary" && snapshot.standings.length) {
		const rows = snapshot.standings.flatMap((s) => {
			const phaseId = s.phaseHint ? phases.get(s.phaseHint) : undefined;
			const teamId = teams.get(s.teamExtId);
			return phaseId && teamId ? [{ phaseId, teamId, group: s.group }] : [];
		});
		if (rows.length) {
			const res = await client.query(
				`INSERT INTO team_phase_groups (phase_id, team_id, group_name)
				 SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::text[])
				 ON CONFLICT (phase_id, team_id)
				 DO UPDATE SET group_name = EXCLUDED.group_name
				 WHERE team_phase_groups.group_name <> EXCLUDED.group_name`,
				[
					rows.map((r) => r.phaseId),
					rows.map((r) => r.teamId),
					rows.map((r) => r.group),
				],
			);
			result.groupsWritten = res.rowCount ?? 0;
		}
	}
	return result;
}

export interface MatchEventsResult {
	/** Partidos cuyo conjunto de eventos se reemplazo. */
	fixtures: number;
	/** Eventos escritos en total. */
	events: number;
	/** Eventos omitidos por equipo sin mapping. */
	skipped: number;
}

/**
 * Reemplaza los goles y tarjetas de cada partido finished/live que la fuente
 * informa con `events` (incluido `[]`). Un partido sin `events` (el payload no
 * trajo `details`) NO se toca: nunca se borra detalle porque la fuente no lo
 * envie. Idempotente: el conjunto de un partido se borra y se vuelve a escribir
 * dentro de la misma transaccion que el snapshot, asi que aplicar dos veces el
 * mismo payload deja lo mismo y un evento corregido por la fuente se corrige.
 *
 * Funciona con cualquier politica (tambien `verify-only`): el detalle no entra
 * en conflicto con la fuente que escribe el resultado. El partido se ubica por
 * el mapping de la fuente o, si no hay, por (fase, local, visitante) en cualquier
 * orientacion.
 */
export async function applyMatchEvents(
	client: PoolClient,
	snapshot: SourceSnapshot,
	opts: Pick<WriteOptions, "seasonYear" | "leagueId">,
): Promise<MatchEventsResult> {
	const result: MatchEventsResult = { fixtures: 0, events: 0, skipped: 0 };
	const withEvents = snapshot.fixtures.filter(
		(f) => f.events != null && (f.status === "finished" || f.status === "live"),
	);
	if (withEvents.length === 0) return result;
	const source = snapshot.source;

	const teams = new Map<string, string>(
		(
			await client.query(
				`SELECT external_id, internal_id FROM source_mappings WHERE source = $1 AND entity_type = 'team'`,
				[source],
			)
		).rows.map((r) => [r.external_id as string, r.internal_id as string]),
	);
	const byExt = new Map<string, string>(
		(
			await client.query(
				`SELECT external_id, internal_id FROM source_mappings WHERE source = $1 AND entity_type = 'fixture'`,
				[source],
			)
		).rows.map((r) => [r.external_id as string, r.internal_id as string]),
	);
	const rows = (
		await client.query(
			`SELECT f.id, f.phase_id, p.slug AS phase_slug, p.legs, f.home_team_id, f.away_team_id, f.status
			   FROM fixtures f
			   JOIN season_phases p ON p.id = f.phase_id
			   JOIN seasons s ON s.id = f.season_id
			  WHERE s.league_id = $1 AND s.year_start = $2`,
			[opts.leagueId, opts.seasonYear],
		)
	).rows as Array<{
		id: string;
		phase_slug: string;
		legs: number | null;
		home_team_id: string;
		away_team_id: string;
		status: string;
	}>;
	const byId = new Map(rows.map((r) => [r.id, r]));
	const byIdentity = new Map(
		rows.map((r) => [`${r.phase_slug}|${r.home_team_id}|${r.away_team_id}`, r]),
	);
	const byReversed = (phase: string, home: string, away: string) => {
		const r = byIdentity.get(`${phase}|${home}|${away}`);
		return r && r.legs !== 2 ? r : undefined;
	};

	const ids: string[] = [];
	const cols = {
		fixture: [] as string[],
		team: [] as string[],
		type: [] as string[],
		minute: [] as number[],
		extra: [] as Array<number | null>,
		name: [] as Array<string | null>,
		jersey: [] as Array<number | null>,
		ext: [] as string[],
		seq: [] as number[],
	};
	for (const f of withEvents) {
		const home = teams.get(f.homeTeamExtId);
		const away = teams.get(f.awayTeamExtId);
		if (!home || !away || !f.phaseHint) continue;
		const mappedId = byExt.get(f.externalId);
		const cur =
			(mappedId ? byId.get(mappedId) : undefined) ??
			byIdentity.get(`${f.phaseHint}|${home}|${away}`) ??
			// Sin localia invertida en ida y vuelta: seria la otra pierna del cruce.
			byReversed(f.phaseHint, away, home);
		// Solo partidos ya jugados o en juego en la base.
		if (!cur || (cur.status !== "finished" && cur.status !== "live")) continue;
		ids.push(cur.id);
		for (const e of f.events ?? []) {
			const team = teams.get(e.teamExtId);
			if (!team) {
				result.skipped++;
				continue;
			}
			cols.fixture.push(cur.id);
			cols.team.push(team);
			cols.type.push(e.type);
			cols.minute.push(e.minute);
			cols.extra.push(e.minuteExtra);
			cols.name.push(e.playerName);
			cols.jersey.push(e.jersey);
			cols.ext.push(e.externalId);
			cols.seq.push(e.seq);
		}
	}
	if (ids.length === 0) return result;

	await client.query(
		`DELETE FROM match_events WHERE fixture_id = ANY($1::uuid[])`,
		[ids],
	);
	if (cols.fixture.length) {
		await client.query(
			`INSERT INTO match_events (fixture_id, team_id, type, minute, minute_extra, player_name, jersey, external_id, seq)
			 SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::text[], $4::int[], $5::int[], $6::text[], $7::int[], $8::text[], $9::int[])`,
			[
				cols.fixture,
				cols.team,
				cols.type,
				cols.minute,
				cols.extra,
				cols.name,
				cols.jersey,
				cols.ext,
				cols.seq,
			],
		);
	}
	result.fixtures = ids.length;
	result.events = cols.fixture.length;
	return result;
}
