import { query, queryOne } from "@/lib/db";
import type { League, Season } from "@/lib/types";

type LeagueRow = League;
type SeasonRow = Season;

export interface CurrentLeague {
	league: LeagueRow & { name: string };
	season: SeasonRow | null;
}

export interface LeagueWithName {
	id: string;
	slug: string;
	country_code: string;
	tier: number;
	type: "league" | "cup";
	logo_url: string | null;
	name: string;
}

/**
 * Fetch the current league (liga-profesional) with its active season.
 */
export async function getCurrentLeague(): Promise<CurrentLeague | null> {
	const { data: league } = await queryOne<LeagueRow>(
		"SELECT id, slug, country_code, tier, type, logo_url FROM leagues WHERE slug = $1 LIMIT 2",
		["liga-profesional"],
	);

	if (!league) return null;

	const [translationsResult, seasonResult] = await Promise.all([
		query<{ locale: string; name: string }>(
			"SELECT locale, name FROM league_translations WHERE league_id = $1",
			[league.id],
		),
		queryOne<SeasonRow>(
			`SELECT id, name, year_start, year_end, is_current FROM seasons
			WHERE league_id = $1 AND is_current = true
			ORDER BY year_start DESC LIMIT 2`,
			[league.id],
		),
	]);

	const translations = translationsResult.data ?? [];
	const season = seasonResult.data ?? null;

	const name = translations.find((t) => t.locale === "es")?.name ?? league.slug;

	return {
		league: { ...league, name },
		season,
	};
}

/**
 * Fetch all leagues with their Spanish translations.
 */
export async function getAllLeagues(): Promise<LeagueWithName[]> {
	const { data: leagues } = await query<LeagueRow>(
		"SELECT id, slug, country_code, tier, type, logo_url FROM leagues ORDER BY tier",
	);

	if (!leagues || leagues.length === 0) return [];

	const leagueIds = leagues.map((l) => l.id);

	const { data: translations } = await query<{
		league_id: string;
		locale: string;
		name: string;
	}>(
		"SELECT league_id, locale, name FROM league_translations WHERE league_id = ANY($1::uuid[])",
		[leagueIds],
	);

	const translationMap = new Map<string, string>();
	for (const t of translations ?? []) {
		if (t.locale === "es") translationMap.set(t.league_id, t.name);
		// fallback: first translation found
		if (!translationMap.has(t.league_id)) {
			translationMap.set(t.league_id, t.name);
		}
	}

	return leagues.map((league) => ({
		id: league.id,
		slug: league.slug,
		country_code: league.country_code,
		tier: league.tier,
		type: league.type,
		logo_url: league.logo_url,
		name: translationMap.get(league.id) ?? league.slug,
	}));
}

/**
 * Get the current season ID for Liga Profesional.
 * Resolves the league by slug first, then finds the most recent marked
 * season that actually has fixture data, falling back to the latest
 * season if none have data yet.
 */
async function getCurrentSeasonId(): Promise<string | null> {
	// Current seasons for the league, most-recent first
	const { data: seasons } = await query<{ id: string }>(
		`SELECT s.id FROM seasons s
		JOIN leagues l ON l.id = s.league_id
		WHERE l.slug = $1 AND s.is_current = true
		ORDER BY s.year_start DESC`,
		["liga-profesional"],
	);

	if (!seasons || seasons.length === 0) return null;

	// Prefer the first season that has actual fixture data
	for (const season of seasons) {
		const { data } = await query<{ count: string }>(
			"SELECT COUNT(*) AS count FROM fixtures WHERE season_id = $1",
			[season.id],
		);
		if (Number(data?.[0]?.count ?? 0) > 0) return season.id;
	}

	// Fallback: return the most recent season even if empty
	return seasons[0].id;
}

export async function getStandings(group?: string) {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return [];

	const params: unknown[] = [seasonId];
	let where = "WHERE s.season_id = $1";
	if (group) {
		params.push(group);
		where += " AND s.group_name = $2";
	}

	const { data } = await query<Record<string, unknown>>(
		`SELECT s.points, s.played, s.won, s.drawn, s.lost, s.goals_for, s.goals_against,
			s.goal_difference, s.form, s.group_name,
			CASE WHEN t.id IS NULL THEN NULL ELSE json_build_object(
				'id', t.id, 'name', t.name, 'slug', t.slug,
				'logo_url', t.logo_url, 'short_code', t.short_code
			) END AS team
		FROM team_season_stats s
		LEFT JOIN teams t ON t.id = s.team_id
		${where}
		ORDER BY s.points DESC, s.goal_difference DESC, s.goals_for DESC`,
		params,
	);

	return (data || []).map(
		(
			// reason: join result shape is not worth typing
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

// reason: join result shape is not worth typing
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FixtureRow = any;

export async function getFixtures(
	round?: number,
): Promise<{ rounds: number[]; fixtures: FixtureRow[] }> {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return { rounds: [], fixtures: [] };

	const params: unknown[] = [seasonId];
	let where = "WHERE f.season_id = $1";
	if (round) {
		params.push(round);
		where += " AND f.round = $2";
	}

	const { data } = await query<Record<string, unknown>>(
		`SELECT f.id, f.match_date, f.round, f.status, f.home_score, f.away_score, f.minute,
			CASE WHEN hmt.id IS NULL THEN NULL ELSE json_build_object(
				'id', hmt.id, 'name', hmt.name, 'slug', hmt.slug,
				'logo_url', hmt.logo_url, 'short_code', hmt.short_code
			) END AS home_team,
			CASE WHEN awt.id IS NULL THEN NULL ELSE json_build_object(
				'id', awt.id, 'name', awt.name, 'slug', awt.slug,
				'logo_url', awt.logo_url, 'short_code', awt.short_code
			) END AS away_team
		FROM fixtures f
		LEFT JOIN teams hmt ON hmt.id = f.home_team_id
		LEFT JOIN teams awt ON awt.id = f.away_team_id
		${where}
		ORDER BY f.match_date ASC`,
		params,
	);

	// Get available rounds
	const { data: roundsData } = await query<{ round: number | null }>(
		"SELECT DISTINCT round FROM fixtures WHERE season_id = $1 ORDER BY round",
		[seasonId],
	);

	const rounds = [
		...new Set((roundsData || []).map((r) => r.round)),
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

	const { data } = await query<Record<string, unknown>>(
		`SELECT ps.value,
			CASE WHEN p.id IS NULL THEN NULL ELSE json_build_object(
				'id', p.id, 'name', p.name, 'slug', p.slug, 'photo_url', p.photo_url
			) END AS player
		FROM player_stats ps
		LEFT JOIN players p ON p.id = ps.player_id
		WHERE ps.season_id = $1 AND ps.stat_type = $2
		ORDER BY ps.value DESC
		LIMIT 5`,
		[seasonId, statType],
	);

	return (data || []).map(
		(
			// reason: join result shape is not worth typing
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
