import type { Outcome } from "@/lib/analytics/matches";
import { isPlayed, recentForm } from "@/lib/analytics/matches";
import type { Match, StandingRow, TeamRef } from "@/lib/data/types";

/** Resumen liviano de un equipo, serializable, para la tarjeta "Mi equipo". */
export interface TeamSummary {
	name: string;
	slug: string;
	shortCode: string | null;
	zone: { group: string; position: number; points: number } | null;
	annual: { position: number; points: number } | null;
	form: Outcome[];
	next: {
		date: string;
		home: boolean;
		rival: string;
		rivalSlug: string;
	} | null;
}

/** Un resumen por equipo, indexado por slug. */
export function buildTeamSummaries(
	teams: TeamRef[],
	zones: StandingRow[],
	annual: StandingRow[],
	matches: Match[],
): Record<string, TeamSummary> {
	const out: Record<string, TeamSummary> = {};
	for (const team of teams) {
		const zone = zones.find((r) => r.team.id === team.id);
		const ann = annual.find((r) => r.team.id === team.id);
		const mine = matches.filter(
			(m) => m.homeId === team.id || m.awayId === team.id,
		);
		const next = mine
			.filter(
				(m) =>
					!isPlayed(m) && m.status !== "cancelled" && m.status !== "finished",
			)
			.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0];
		out[team.slug] = {
			name: team.name,
			slug: team.slug,
			shortCode: team.shortCode,
			zone: zone?.group
				? { group: zone.group, position: zone.position, points: zone.points }
				: null,
			annual: ann ? { position: ann.position, points: ann.points } : null,
			form: recentForm(mine, team.id, 5),
			next: next
				? {
						date: next.date,
						home: next.homeId === team.id,
						rival: next.homeId === team.id ? next.away.name : next.home.name,
						rivalSlug:
							next.homeId === team.id ? next.away.slug : next.home.slug,
					}
				: null,
		};
	}
	return out;
}
