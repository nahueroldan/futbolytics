import type { PoolClient } from "pg";
import type { SourceName, SourceSnapshot } from "./sources/types";
import { recordIssue } from "./write";

export interface StandingsMismatch {
	source: SourceName;
	phase: string;
	teamId: string;
	teamExtId: string;
	derived: { played: number; points: number };
	reported: { played: number; points: number };
}

export interface ReconcileResult {
	compared: number;
	unmapped: number;
	mismatches: StandingsMismatch[];
}

/**
 * Compara la tabla derivada de fixtures (3/1/0 sobre partidos finished de fases
 * regulares; sin ajustes de puntos) con la que reportan las fuentes.
 * Cada diferencia queda como incidencia `standings_mismatch`.
 */
export async function reconcileStandings(
	client: PoolClient,
	seasonYear: number,
	snapshots: SourceSnapshot[],
	leagueSlug = "liga-profesional",
): Promise<ReconcileResult> {
	const derivedRows = (
		await client.query(
			`WITH m AS (
			   SELECT f.phase_id, f.home_team_id AS team_id, f.home_score AS gf, f.away_score AS ga
			     FROM fixtures f JOIN seasons s ON s.id = f.season_id JOIN leagues l ON l.id = s.league_id
			    WHERE l.slug = $1 AND s.year_start = $2 AND f.status = 'finished'
			   UNION ALL
			   SELECT f.phase_id, f.away_team_id, f.away_score, f.home_score
			     FROM fixtures f JOIN seasons s ON s.id = f.season_id JOIN leagues l ON l.id = s.league_id
			    WHERE l.slug = $1 AND s.year_start = $2 AND f.status = 'finished'
			 )
			 SELECT p.slug AS phase, m.team_id,
			        count(*)::int AS played,
			        sum(CASE WHEN m.gf > m.ga THEN 3 WHEN m.gf = m.ga THEN 1 ELSE 0 END)::int AS points
			   FROM m JOIN season_phases p ON p.id = m.phase_id AND p.kind = 'regular'
			  GROUP BY p.slug, m.team_id`,
			[leagueSlug, seasonYear],
		)
	).rows as Array<{
		phase: string;
		team_id: string;
		played: number;
		points: number;
	}>;
	const derived = new Map(
		derivedRows.map((r) => [`${r.phase}|${r.team_id}`, r]),
	);

	const result: ReconcileResult = { compared: 0, unmapped: 0, mismatches: [] };
	for (const snap of snapshots) {
		if (snap.standings.length === 0) continue;
		const teams = new Map<string, string>(
			(
				await client.query(
					`SELECT external_id, internal_id FROM source_mappings WHERE source = $1 AND entity_type = 'team'`,
					[snap.source],
				)
			).rows.map((r) => [r.external_id as string, r.internal_id as string]),
		);
		const currentIds = new Set<string>();
		const phases = new Set<string>();
		for (const s of snap.standings) {
			if (!s.phaseHint) continue;
			phases.add(s.phaseHint);
			const teamId = teams.get(s.teamExtId);
			if (!teamId) {
				result.unmapped++;
				continue;
			}
			result.compared++;
			const d = derived.get(`${s.phaseHint}|${teamId}`) ?? {
				played: 0,
				points: 0,
			};
			if (d.played !== s.played || d.points !== s.points) {
				const mismatch: StandingsMismatch = {
					source: snap.source,
					phase: s.phaseHint,
					teamId,
					teamExtId: s.teamExtId,
					derived: { played: d.played, points: d.points },
					reported: { played: s.played, points: s.points },
				};
				result.mismatches.push(mismatch);
				const entityId = `${s.phaseHint}:${teamId}`;
				currentIds.add(entityId);
				await recordIssue(client, {
					kind: "standings_mismatch",
					entityType: "team",
					entityId,
					source: snap.source,
					details: {
						derived: mismatch.derived,
						reported: mismatch.reported,
						group: s.group,
					},
				});
			}
		}
		// Diferencias que ya no existen para las fases comparadas: se cierran.
		for (const phase of phases) {
			await client.query(
				`UPDATE data_quality_issues SET resolved_at = now()
				  WHERE kind = 'standings_mismatch' AND source = $1 AND resolved_at IS NULL
				    AND entity_id LIKE $2 AND NOT (entity_id = ANY($3::text[]))`,
				[snap.source, `${phase}:%`, [...currentIds]],
			);
		}
	}
	return result;
}
