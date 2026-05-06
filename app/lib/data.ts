import { supabase } from "@/lib/db";

/**
 * Get the current season ID for Liga Profesional.
 * Uses a raw filter on the leagues join that isn't modeled in the Database type.
 */
async function getCurrentSeasonId(): Promise<string | null> {
	// reason: leagues is a foreign relation not in the typed Database schema
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const { data, error } = await (supabase.from("seasons") as any)
		.select("id")
		.eq("is_current", true)
		.eq("leagues.slug", "liga-profesional")
		.order("year_start", { ascending: false })
		.limit(1)
		.single();

	if (error || !data) return null;
	return data.id as string;
}

export async function getStandings(group?: string) {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return [];

	let query = supabase
		.from("team_season_stats")
		.select(
			"points, played, won, drawn, lost, goals_for, goals_against, goal_difference, form, group_name, team:teams(id, name, slug, logo_url, short_code)",
		)
		.eq("season_id", seasonId)
		.order("points", { ascending: false })
		.order("goal_difference", { ascending: false })
		.order("goals_for", { ascending: false });

	if (group) query = query.eq("group_name", group);

	const { data } = await query;
	return (data || []).map(
		(
			// reason: Supabase join return type is complex and not worth deriving from Database type
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			row: any,
			i: number,
		) => ({
			position: i + 1,
			team: {
				id: row.team?.id ?? "",
				name: row.team?.name ?? row.team?.slug ?? "",
				slug: row.team?.slug ?? "",
				short_code: row.team?.short_code ?? null,
				logo_url: row.team?.logo_url ?? null,
			},
			points: row.points,
			played: row.played,
			won: row.won,
			drawn: row.drawn,
			lost: row.lost,
			goals_for: row.goals_for,
			goals_against: row.goals_against,
			goal_difference: row.goal_difference,
			group: row.group_name,
			form: Array.isArray(row.form) ? (row.form as string[]) : [],
		}),
	);
}

// reason: Supabase join return type is complex — not worth deriving from Database type
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FixtureRow = any;

export async function getFixtures(
	round?: number,
): Promise<{ rounds: number[]; fixtures: FixtureRow[] }> {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return { rounds: [], fixtures: [] };

	let query = supabase
		.from("fixtures")
		.select(
			"id, match_date, round, status, home_score, away_score, minute, home_team:teams!fixtures_home_team_id_fkey(id, name, slug, logo_url, short_code), away_team:teams!fixtures_away_team_id_fkey(id, name, slug, logo_url, short_code)",
		)
		.eq("season_id", seasonId)
		.order("match_date", { ascending: true });

	if (round) query = query.eq("round", round);

	const { data } = await query;

	// Get available rounds
	const { data: roundsData } = await supabase
		.from("fixtures")
		.select("round")
		.eq("season_id", seasonId)
		.order("round");

	// reason: Supabase select returns unknown shape for group-by queries
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const rounds = [
		...new Set((roundsData || []).map((r: any) => r.round)),
	] as number[];

	return { rounds, fixtures: (data as FixtureRow[]) || [] };
}

export async function getTopPlayers(
	statType: "goals" | "assists" | "yellow_cards",
) {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return [];

	const { data } = await supabase
		.from("player_stats")
		.select("value, player:players(id, name, slug, photo_url)")
		.eq("season_id", seasonId)
		.eq("stat_type", statType)
		.order("value", { ascending: false })
		.limit(5);

	return (data || []).map(
		(
			// reason: Supabase join return type is complex
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			row: any,
			i: number,
		) => ({
			position: i + 1,
			player: {
				id: row.player?.id ?? "",
				name: row.player?.name ?? "",
				slug: row.player?.slug ?? "",
				photo_url: row.player?.photo_url ?? null,
			},
			value: row.value,
		}),
	);
}
