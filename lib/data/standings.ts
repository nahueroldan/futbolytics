import { cache } from "react";
import type { Outcome } from "@/lib/analytics/matches";
import { DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import type { Tournament } from "@/lib/tournaments";
import { readCachedByComp } from "./cache";
import { query } from "./query";
import { getSeasonContext } from "./season";
import type { StandingRow } from "./types";

interface Raw {
	position: number;
	points: number;
	played: number;
	won: number;
	drawn: number;
	lost: number;
	goals_for: number;
	goals_against: number;
	goal_difference: number;
	group_name: string | null;
	form: unknown;
	tie_unresolved: boolean;
	team_id: string;
	team_name: string;
	team_slug: string;
	team_code: string | null;
}

const COLUMNS = `s.position, s.points, s.played, s.won, s.drawn, s.lost,
	s.goals_for, s.goals_against, s.goal_difference, s.form, s.tie_unresolved,
	t.id AS team_id, t.name AS team_name, t.slug AS team_slug, t.short_code AS team_code`;

function map(r: Raw): StandingRow {
	return {
		position: Number(r.position),
		team: {
			id: r.team_id,
			name: r.team_name,
			slug: r.team_slug,
			shortCode: r.team_code,
		},
		points: r.points,
		played: r.played,
		won: r.won,
		drawn: r.drawn,
		lost: r.lost,
		goalsFor: r.goals_for,
		goalsAgainst: r.goals_against,
		goalDifference: r.goal_difference,
		group: r.group_name,
		form: Array.isArray(r.form) ? (r.form as Outcome[]) : [],
		tieUnresolved: r.tie_unresolved,
	};
}

/**
 * Posiciones de todas las zonas de la fase de zonas de `torneo`
 * (`v_phase_standings`); sin torneo, la fase vigente.
 */
export const getZoneStandings = cache(
	async (
		torneo?: Tournament,
		compKey: string = DEFAULT_COMPETITION_KEY,
	): Promise<StandingRow[]> => {
		const ctx = await getSeasonContext(compKey);
		const phase = torneo
			? ctx?.phases.find((p) => p.kind === "regular" && p.slug === torneo)
			: ctx?.standingsPhase;
		if (!phase) return [];
		return readCachedByComp(
			"zone-standings",
			compKey,
			[phase.slug],
			async () => {
				const { data } = await query<Raw>(
					`SELECT ${COLUMNS}, s.group_name
			   FROM v_phase_standings s
			   JOIN teams t ON t.id = s.team_id
			  WHERE s.phase_id = $1
			  ORDER BY s.group_name, s.position, t.name`,
					[phase.id],
				);
				return (data ?? []).map(map);
			},
		);
	},
);

/** Tabla anual (`v_annual_standings`). */
export const getAnnualStandings = cache(
	async (compKey: string = DEFAULT_COMPETITION_KEY): Promise<StandingRow[]> => {
		const ctx = await getSeasonContext(compKey);
		if (!ctx) return [];
		return readCachedByComp("annual-standings", compKey, [], async () => {
			const { data } = await query<Raw>(
				`SELECT ${COLUMNS}, NULL::text AS group_name
			   FROM v_annual_standings s
			   JOIN teams t ON t.id = s.team_id
			  WHERE s.season_id = $1
			  ORDER BY s.position, t.name`,
				[ctx.season.id],
			);
			return (data ?? []).map(map);
		});
	},
);

export function zoneNames(rows: StandingRow[]): string[] {
	return [
		...new Set(rows.map((r) => r.group).filter((g): g is string => !!g)),
	].sort();
}
