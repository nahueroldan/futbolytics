import { supabase } from "@/lib/db";

export function getTeams(
	countryCode: string | null,
	page: number,
	perPage: number,
) {
	let query = supabase.from("teams").select("*", { count: "exact" });

	if (countryCode) {
		query = query.eq("country_code", countryCode);
	}

	const from = (page - 1) * perPage;
	const to = from + perPage - 1;

	return query.order("slug").range(from, to);
}

export function getTeamBySlug(slug: string) {
	return supabase.from("teams").select("*").eq("slug", slug).single();
}

export function getTeamTranslationsByTeamIds(teamIds: string[]) {
	return supabase.from("team_translations").select("*").in("team_id", teamIds);
}

export function getTeamTranslationsByTeamId(teamId: string) {
	return supabase.from("team_translations").select("*").eq("team_id", teamId);
}

export function getFixturesByTeamId(teamId: string) {
	return supabase
		.from("fixtures")
		.select("season_id")
		.or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`);
}

export function getSeasonsByIds(seasonIds: string[]) {
	return supabase.from("seasons").select("league_id").in("id", seasonIds);
}

export function getLeaguesByIds(leagueIds: string[]) {
	return supabase.from("leagues").select("*").in("id", leagueIds).order("slug");
}
