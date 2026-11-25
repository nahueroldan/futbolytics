import { jsonObject, queryOne, queryPaged } from "@/lib/db";
import type { FixtureDetailRow, FixtureRow } from "./types";

const TEAM_COLUMNS = ["id", "name", "slug", "logo_url", "short_code"];

// NOTE: the `fixture_tv` and `lineups` tables were dropped in migration 010,
// so `tv_channels` and `lineups` are returned empty.
const FIXTURE_COLUMNS = `
	f.id, f.season_id, f.match_date, f.round, f.status, f.home_score, f.away_score, f.minute,
	${jsonObject("hmt", TEAM_COLUMNS)} AS home_team,
	${jsonObject("awt", TEAM_COLUMNS)} AS away_team,
	${jsonObject("st", ["id", "name", "city", "capacity"])} AS stadium,
	${jsonObject("rf", ["id", "name", "nationality"])} AS referee,
	'[]'::json AS tv_channels`;

const FIXTURE_JOINS = `
	FROM fixtures f
	LEFT JOIN teams hmt ON hmt.id = f.home_team_id
	LEFT JOIN teams awt ON awt.id = f.away_team_id
	LEFT JOIN stadiums st ON st.id = f.stadium_id
	LEFT JOIN referees rf ON rf.id = f.referee_id`;

export function getFixtures(params: {
	page: number;
	perPage: number;
	status?: string;
	round?: number;
	date?: string;
	team?: string;
	season?: string;
}) {
	const { page, perPage, status, round, date, team, season } = params;
	const values: unknown[] = [];
	const conditions: string[] = [];
	const bind = (value: unknown) => {
		values.push(value);
		return `$${values.length}`;
	};

	if (status) conditions.push(`f.status = ${bind(status)}`);
	if (round) conditions.push(`f.round = ${bind(round)}`);
	if (date) {
		conditions.push(
			`(f.match_date AT TIME ZONE 'UTC')::date = ${bind(date)}::date`,
		);
	}
	if (season) conditions.push(`f.season_id = ${bind(season)}`);
	if (team) {
		const slug = bind(team);
		conditions.push(
			`(f.home_team_id IN (SELECT id FROM teams WHERE slug = ${slug}) OR f.away_team_id IN (SELECT id FROM teams WHERE slug = ${slug}))`,
		);
	}

	const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
	const limit = bind(perPage);
	const offset = bind((page - 1) * perPage);

	return queryPaged<FixtureRow>(
		`SELECT ${FIXTURE_COLUMNS} ${FIXTURE_JOINS} ${where}
		ORDER BY f.match_date DESC LIMIT ${limit} OFFSET ${offset}`,
		values,
		`SELECT COUNT(*) AS count FROM fixtures f ${where}`,
		values.slice(0, -2),
	);
}

export function getFixtureById(id: string) {
	return queryOne<FixtureDetailRow>(
		`SELECT ${FIXTURE_COLUMNS}, f.attendance,
			COALESCE((
				SELECT json_agg(json_build_object(
					'id', e.id, 'type', e.type, 'minute', e.minute,
					'minute_extra', e.minute_extra, 'detail', e.detail, 'team_id', e.team_id,
					'player', ${jsonObject("p", ["name"], "id")},
					'assist_player', ${jsonObject("ap", ["name"], "id")}
				) ORDER BY e.minute, e.minute_extra NULLS FIRST)
				FROM match_events e
				LEFT JOIN players p ON p.id = e.player_id
				LEFT JOIN players ap ON ap.id = e.assist_player_id
				WHERE e.fixture_id = f.id
			), '[]'::json) AS events,
			'[]'::json AS lineups
		${FIXTURE_JOINS}
		WHERE f.id = $1`,
		[id],
	);
}

export function getSeasonByLeagueSlug(leagueSlug: string) {
	return queryOne(
		`SELECT s.id, s.year_start, s.name, s.is_current
		FROM seasons s
		JOIN leagues l ON l.id = s.league_id
		WHERE l.slug = $1 AND s.is_current = true
		ORDER BY s.year_start DESC
		LIMIT 1`,
		[leagueSlug],
	);
}
