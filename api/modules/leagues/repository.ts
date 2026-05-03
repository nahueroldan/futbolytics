import { supabase } from "@/lib/db";

export function getLeagues(
	countryCode: string | null,
	tier: number | null,
	page: number,
	perPage: number,
) {
	let query = supabase.from("leagues").select("*", { count: "exact" });

	if (countryCode) {
		query = query.eq("country_code", countryCode);
	}
	if (tier !== null) {
		query = query.eq("tier", tier);
	}

	const from = (page - 1) * perPage;
	const to = from + perPage - 1;

	return query.order("slug").range(from, to);
}

export function getLeagueBySlug(slug: string) {
	return supabase.from("leagues").select("*").eq("slug", slug).single();
}

export function getLeagueTranslationsByLeagueIds(leagueIds: string[]) {
	return supabase
		.from("league_translations")
		.select("*")
		.in("league_id", leagueIds);
}

export function getLeagueTranslationsByLeagueId(leagueId: string) {
	return supabase
		.from("league_translations")
		.select("*")
		.eq("league_id", leagueId);
}

export function getSeasonsByLeagueId(leagueId: string) {
	return supabase
		.from("seasons")
		.select("*")
		.eq("league_id", leagueId)
		.order("year_start", { ascending: false });
}
