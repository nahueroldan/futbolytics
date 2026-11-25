import { query, queryOne, queryPaged } from "@/lib/db";

export function getTeams(
	countryCode: string | null,
	page: number,
	perPage: number,
) {
	const params: unknown[] = [];
	let where = "";
	if (countryCode) {
		params.push(countryCode);
		where = `WHERE country_code = $${params.length}`;
	}

	return queryPaged(
		`SELECT * FROM teams ${where} ORDER BY slug LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
		[...params, perPage, (page - 1) * perPage],
		`SELECT COUNT(*) AS count FROM teams ${where}`,
		params,
	);
}

export function getTeamBySlug(slug: string) {
	return queryOne("SELECT * FROM teams WHERE slug = $1 LIMIT 2", [slug]);
}

export function getFixturesByTeamId(teamId: string) {
	return query(
		"SELECT season_id FROM fixtures WHERE home_team_id = $1 OR away_team_id = $1",
		[teamId],
	);
}

export function getSeasonsByIds(seasonIds: string[]) {
	return query("SELECT league_id FROM seasons WHERE id = ANY($1::uuid[])", [
		seasonIds,
	]);
}

export function getLeaguesByIds(leagueIds: string[]) {
	return query(
		"SELECT * FROM leagues WHERE id = ANY($1::uuid[]) ORDER BY slug",
		[leagueIds],
	);
}
