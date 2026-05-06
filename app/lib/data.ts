import { supabase } from "@/lib/db";

/**
 * Get the current season ID for Liga Profesional.
 * Resolves the league by slug first, then finds the most recent marked
 * season that actually has fixture data, falling back to the latest
 * season if none have data yet.
 */
async function getCurrentSeasonId(): Promise<string | null> {
	// Resolve league by slug
	const { data: league } = (await supabase
		.from("leagues")
		.select("id")
		.eq("slug", "liga-profesional")
		.single()) as { data: { id: string } | null; error: unknown };

	if (!league) return null;

	// Get seasons for this league, sorted most-recent first
	const { data: seasons } = (await supabase
		.from("seasons")
		.select("id")
		.eq("league_id", league.id)
		.eq("is_current", true)
		.order("year_start", { ascending: false })) as {
		data: { id: string }[] | null;
		error: unknown;
	};

	if (!seasons || seasons.length === 0) return null;

	// Prefer the first season that has actual fixture data
	for (const season of seasons) {
		const { count } = (await supabase
			.from("fixtures")
			.select("*", { count: "exact", head: true })
			.eq("season_id", season.id)) as {
			count: number | null;
			error: unknown;
		};

		if (count && count > 0) return season.id;
	}

	// Fallback: return the most recent season even if empty
	return seasons[0].id;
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

	const { data } = (await query) as {
		data: Record<string, unknown>[] | null;
		error: unknown;
	};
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

	const { data } = (await query) as {
		data: Record<string, unknown>[] | null;
		error: unknown;
	};

	// Get available rounds
	const { data: roundsData } = (await supabase
		.from("fixtures")
		.select("round")
		.eq("season_id", seasonId)
		.order("round")) as {
		data: { round: number | null }[] | null;
		error: unknown;
	};

	// reason: Supabase select returns unknown shape for group-by queries
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const rounds = [
		...new Set((roundsData || []).map((r: any) => r.round)),
	] as number[];

	return { rounds, fixtures: (data as FixtureRow[]) || [] };
}

/**
 * Returns the combined "Anual" table (Zona A + Zona B), re-sorted by
 * points → goal difference → goals for, with positions recalculated.
 */
export async function getAnnualStandings() {
	const [zonaA, zonaB] = await Promise.all([
		getStandings("A"),
		getStandings("B"),
	]);

	return [...zonaA, ...zonaB]
		.sort((a, b) => {
			if (b.points !== a.points) return b.points - a.points;
			if (b.goal_difference !== a.goal_difference)
				return b.goal_difference - a.goal_difference;
			return b.goals_for - a.goals_for;
		})
		.map((row, i) => ({ ...row, position: i + 1 }));
}

/**
 * Returns the team with the most points across both zones.
 */
export async function getLeader() {
	const annual = await getAnnualStandings();
	const top = annual[0];
	if (!top) return null;
	return {
		short_code: top.team.short_code,
		logo_url: top.team.logo_url,
		points: top.points,
	};
}

export async function getTopPlayers(
	statType: "goals" | "assists" | "yellow_cards",
) {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return [];

	const { data } = (await supabase
		.from("player_stats")
		.select("value, player:players(id, name, slug, photo_url)")
		.eq("season_id", seasonId)
		.eq("stat_type", statType)
		.order("value", { ascending: false })
		.limit(5)) as {
		data: Record<string, unknown>[] | null;
		error: unknown;
	};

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
