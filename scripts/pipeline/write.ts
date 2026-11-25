import type { PoolClient } from "pg";
import type { NormalizedFixture, SourceSnapshot } from "./sources/types";

/**
 * - primary: crea y actualiza partidos (fuente primaria).
 * - update-only: solo estado/score de partidos que ya existen (fuente de respaldo).
 * - verify-only: no modifica partidos; compara y registra conflictos.
 */
export type WritePolicy = "primary" | "update-only" | "verify-only";

export interface WriteOptions {
	policy: WritePolicy;
	seasonYear: number;
	leagueSlug?: string;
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
	has_map: boolean;
}

const key = (phase: string, home: string, away: string) =>
	`${phase}|${home}|${away}`;
const MAX_LISTED = 10;

/** Registra (o refresca) una incidencia abierta de calidad de datos. */
export async function recordIssue(
	client: PoolClient,
	issue: {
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
		  WHERE kind = $1 AND entity_type = $2 AND entity_id = $3 AND source = $4 AND resolved_at IS NULL`,
		[
			issue.kind,
			issue.entityType,
			issue.entityId,
			issue.source,
			JSON.stringify(issue.details),
		],
	);
	if (rowCount === 0) {
		await client.query(
			`INSERT INTO data_quality_issues (kind, entity_type, entity_id, source, details)
			 VALUES ($1, $2, $3, $4, $5::jsonb)`,
			[
				issue.kind,
				issue.entityType,
				issue.entityId,
				issue.source,
				JSON.stringify(issue.details),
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
		`SELECT s.id FROM seasons s JOIN leagues l ON l.id = s.league_id
		  WHERE l.slug = $1 AND s.year_start = $2`,
		[opts.leagueSlug ?? "liga-profesional", opts.seasonYear],
	);
	if (season.rowCount === 0)
		throw new Error(
			`no existe la temporada ${opts.seasonYear} (correr db:seed)`,
		);
	const seasonId = season.rows[0].id as string;

	const phases = new Map<string, string>(
		(
			await client.query(
				`SELECT slug, id FROM season_phases WHERE season_id = $1`,
				[seasonId],
			)
		).rows.map((r) => [r.slug as string, r.id as string]),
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
			  WHERE kind = 'unmapped_team' AND source = $1 AND resolved_at IS NULL AND entity_id = ANY($2::text[])`,
			[source, [...teams.keys()].map((k) => `${source}:${k}`)],
		);
	}

	const existingRows = (
		await client.query(
			`SELECT f.id, f.phase_id, f.home_team_id, f.away_team_id, f.match_date, f.round, f.status,
			        f.home_score, f.away_score,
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

	const unmapped = new Map<string, string[]>();
	const kickoffMismatches: string[] = [];
	const seenKeys = new Set<string>();
	const toInsert: Array<{
		f: NormalizedFixture;
		phaseId: string;
		home: string;
		away: string;
	}> = [];
	const toUpdate: Array<{
		id: string;
		date: string;
		round: number;
		status: string;
		home: number | null;
		away: number | null;
	}> = [];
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

		const cur = existing.get(k);
		const kickoffMs = Date.parse(f.kickoffUtc);
		if (!cur) {
			if (opts.policy === "primary") {
				toInsert.push({ f, phaseId, home, away });
				insertedKeyToExt.set(k, f.externalId);
			} else result.skippedNew++;
			continue;
		}

		if (
			opts.policy !== "primary" &&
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
		const next = {
			date:
				opts.policy === "primary" ? f.kickoffUtc : cur.match_date.toISOString(),
			round: opts.policy === "primary" ? f.round : cur.round,
			status: f.status,
			home: hasScore ? f.homeScore : null,
			away: hasScore ? f.awayScore : null,
		};
		const changed =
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
	if (kickoffMismatches.length)
		result.warnings.push(
			`kickoff distinto al guardado en ${kickoffMismatches.length} partido(s): ${kickoffMismatches.slice(0, MAX_LISTED).join("; ")}`,
		);
	if (opts.policy === "verify-only") return result;

	if (toInsert.length) {
		const { rows } = await client.query(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id, match_date, round, status, home_score, away_score)
			 SELECT $1::uuid, * FROM unnest($2::uuid[], $3::uuid[], $4::uuid[], $5::timestamptz[], $6::int[], $7::text[], $8::int[], $9::int[])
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
			    SET match_date = u.d, round = u.r, status = u.s, home_score = u.h, away_score = u.a
			   FROM unnest($1::uuid[], $2::timestamptz[], $3::int[], $4::text[], $5::int[], $6::int[]) AS u(id, d, r, s, h, a)
			  WHERE f.id = u.id`,
			[
				toUpdate.map((u) => u.id),
				toUpdate.map((u) => u.date),
				toUpdate.map((u) => u.round),
				toUpdate.map((u) => u.status),
				toUpdate.map((u) => u.home),
				toUpdate.map((u) => u.away),
			],
		);
		result.updated = toUpdate.length;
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
