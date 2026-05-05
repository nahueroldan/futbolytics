import { supabase } from "@/lib/db";

export async function getFixtures(params: {
	page: number;
	perPage: number;
	status?: string;
	round?: number;
	date?: string;
	team?: string;
	season?: string;
}) {
	const { page, perPage, status, round, date, team, season } = params;
	const from = (page - 1) * perPage;
	const to = from + perPage - 1;

	let query = supabase.from("fixtures").select(
		`
			id, season_id, match_date, round, status, home_score, away_score, minute,
			home_team:teams!fixtures_home_team_id_fkey(id, name, slug, logo_url, short_code),
			away_team:teams!fixtures_away_team_id_fkey(id, name, slug, logo_url, short_code),
			stadium:stadiums(id, name, city, capacity),
			referee:referees(id, name, nationality),
			tv_channels:fixture_tv(
				tv_channel:tv_channels(id, name, country_code, logo_url, streaming)
			)
		`,
		{ count: "exact" },
	);

	if (status) query = query.eq("status", status);
	if (round) query = query.eq("round", round);
	if (date) query = query.eq("match_date::date", date);
	if (season) query = query.eq("season_id", season);

	if (team) {
		// Filter by team slug - need to look up team_id first
		const { data: teamData } = (await supabase
			.from("teams")
			.select("id")
			.eq("slug", team)
			.single()) as { data: { id: string } | null; error: unknown };

		if (teamData) {
			query = query.or(
				`home_team_id.eq.${teamData.id},away_team_id.eq.${teamData.id}`,
			);
		}
	}

	query = query.order("match_date", { ascending: false }).range(from, to);

	return query;
}

export async function getFixtureById(id: string) {
	return supabase
		.from("fixtures")
		.select(
			`
			id, season_id, match_date, round, status, home_score, away_score, minute, attendance,
			home_team:teams!fixtures_home_team_id_fkey(id, name, slug, logo_url, short_code),
			away_team:teams!fixtures_away_team_id_fkey(id, name, slug, logo_url, short_code),
			stadium:stadiums(id, name, city, capacity),
			referee:referees(id, name, nationality),
			tv_channels:fixture_tv(
				tv_channel:tv_channels(id, name, country_code, logo_url, streaming)
			),
			events:match_events(
				id, type, minute, minute_extra, detail, team_id,
				player:players!match_events_player_id_fkey(name),
				assist_player:players!match_events_assist_player_id_fkey(name)
			),
			lineups:lineups(
				id, team_id, is_starter, shirt_number, captain,
				player:players(id, name),
				position:positions(code, label)
			)
		`,
		)
		.eq("id", id)
		.single();
}

export async function getSeasonByLeagueSlug(leagueSlug: string) {
	return supabase
		.from("seasons")
		.select("id, year, name, is_current")
		.eq("leagues.slug", leagueSlug)
		.eq("is_current", true)
		.single();
}
