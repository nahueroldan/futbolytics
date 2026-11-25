import { query, queryOne, queryPaged } from "@/lib/db";

const STANDINGS_SELECT = `
	SELECT s.points, s.played, s.won, s.drawn, s.lost, s.goals_for, s.goals_against,
		s.goal_difference, s.form, s.group_name,
		CASE WHEN t.id IS NULL THEN NULL ELSE json_build_object(
			'id', t.id, 'name', t.name, 'slug', t.slug,
			'logo_url', t.logo_url, 'short_code', t.short_code
		) END AS team
	FROM team_season_stats s
	LEFT JOIN teams t ON t.id = s.team_id`;

const STANDINGS_ORDER =
	"ORDER BY s.points DESC, s.goal_difference DESC, s.goals_for DESC";

export function getLeagues(
	countryCode: string | null,
	tier: number | null,
	page: number,
	perPage: number,
) {
	const params: unknown[] = [];
	const conditions: string[] = [];
	if (countryCode) {
		params.push(countryCode);
		conditions.push(`country_code = $${params.length}`);
	}
	if (tier !== null) {
		params.push(tier);
		conditions.push(`tier = $${params.length}`);
	}
	const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

	return queryPaged(
		`SELECT * FROM leagues ${where} ORDER BY slug LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
		[...params, perPage, (page - 1) * perPage],
		`SELECT COUNT(*) AS count FROM leagues ${where}`,
		params,
	);
}

export function getLeagueBySlug(slug: string) {
	return queryOne("SELECT * FROM leagues WHERE slug = $1 LIMIT 2", [slug]);
}

export function getLeagueTranslationsByLeagueIds(leagueIds: string[]) {
	return query(
		"SELECT * FROM league_translations WHERE league_id = ANY($1::uuid[])",
		[leagueIds],
	);
}

export function getLeagueTranslationsByLeagueId(leagueId: string) {
	return query("SELECT * FROM league_translations WHERE league_id = $1", [
		leagueId,
	]);
}

export function getSeasonsByLeagueId(leagueId: string) {
	return query(
		"SELECT * FROM seasons WHERE league_id = $1 ORDER BY year_start DESC",
		[leagueId],
	);
}

export function getStandingsBySeasonId(seasonId: string, groupName?: string) {
	const params: unknown[] = [seasonId];
	let where = "WHERE s.season_id = $1";
	if (groupName) {
		params.push(groupName);
		where += " AND s.group_name = $2";
	}
	return query(`${STANDINGS_SELECT} ${where} ${STANDINGS_ORDER}`, params);
}

export function getStandingsBySeasonIdAllGroups(seasonId: string) {
	return query(
		`${STANDINGS_SELECT} WHERE s.season_id = $1 ${STANDINGS_ORDER}`,
		[seasonId],
	);
}

/** Resolves to `data: [{ id }]` (at most one row), most recent current season. */
export function getCurrentSeasonByLeagueSlug(leagueSlug: string) {
	return query(
		`SELECT s.id FROM seasons s
		JOIN leagues l ON l.id = s.league_id
		WHERE l.slug = $1 AND s.is_current = true
		ORDER BY s.year_start DESC
		LIMIT 1`,
		[leagueSlug],
	);
}
