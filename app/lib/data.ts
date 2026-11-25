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

export interface CurrentPhase {
	id: string;
	slug: string;
	name: string;
	kind: "regular" | "playoff" | "desempate";
}

/**
 * Fase en curso: la ultima que ya empezo (primer partido en el pasado) entre las
 * que tienen partidos. Si ninguna empezo, la primera. Ej.: 2026-11 = clausura-playoffs.
 */
async function getCurrentPhase(seasonId: string): Promise<CurrentPhase | null> {
	const { data } = await query<CurrentPhase>(
		`SELECT p.id, p.slug, p.name, p.kind
		   FROM season_phases p
		   JOIN LATERAL (SELECT min(f.match_date) AS starts FROM fixtures f WHERE f.phase_id = p.id) s ON s.starts IS NOT NULL
		  WHERE p.season_id = $1
		  ORDER BY (s.starts <= now()) DESC,
		           CASE WHEN s.starts <= now() THEN s.starts END DESC,
		           s.starts ASC
		  LIMIT 1`,
		[seasonId],
	);
	return data?.[0] ?? null;
}

/** Fase de zonas cuyas tablas se muestran: la en curso, o la regular del mismo torneo en playoffs. */
async function getStandingsPhaseId(seasonId: string): Promise<string | null> {
	const current = await getCurrentPhase(seasonId);
	if (!current) return null;
	if (current.kind === "regular") return current.id;
	const { data } = await query<{ id: string }>(
		`SELECT id FROM season_phases WHERE season_id = $1 AND slug = $2`,
		[seasonId, current.slug.replace(/-playoffs$/, "")],
	);
	return data?.[0]?.id ?? current.id;
}

interface StandingRowRaw {
	position: string | number;
	points: number;
	played: number;
	won: number;
	drawn: number;
	lost: number;
	goals_for: number;
	goals_against: number;
	goal_difference: number;
	group_name: string | null;
	form: unknown;
	tie_unresolved: boolean;
	team_id: string | null;
	team_name: string | null;
	team_slug: string | null;
	team_short_code: string | null;
	team_logo_url: string | null;
}

function mapStandingRow(row: StandingRowRaw) {
	return {
		position: Number(row.position),
		team: {
			id: row.team_id ?? "",
			name: row.team_name ?? row.team_slug ?? "",
			slug: row.team_slug ?? "",
			short_code: row.team_short_code ?? null,
			logo_url: row.team_logo_url ?? null,
		},
		points: row.points,
		played: row.played,
		won: row.won,
		drawn: row.drawn,
		lost: row.lost,
		goals_for: row.goals_for,
		goals_against: row.goals_against,
		goal_difference: row.goal_difference,
		group: row.group_name ?? "",
		form: Array.isArray(row.form) ? (row.form as string[]) : [],
		tie_unresolved: row.tie_unresolved,
	};
}

const STANDING_COLUMNS = `s.position, s.points, s.played, s.won, s.drawn, s.lost, s.goals_for,
			s.goals_against, s.goal_difference, s.form, s.tie_unresolved,
			t.id AS team_id, t.name AS team_name, t.slug AS team_slug,
			t.short_code AS team_short_code, t.logo_url AS team_logo_url`;

/** Tabla de posiciones de una zona de la fase de zonas en curso (`v_phase_standings`). */
export async function getStandings(group?: string) {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return [];
	const phaseId = await getStandingsPhaseId(seasonId);
	if (!phaseId) return [];

	const params: unknown[] = [phaseId];
	let where = "WHERE s.phase_id = $1";
	if (group) {
		params.push(group);
		where += " AND s.group_name = $2";
	}

	const { data } = await query<StandingRowRaw & { group_name: string }>(
		`SELECT ${STANDING_COLUMNS}, s.group_name
		FROM v_phase_standings s
		LEFT JOIN teams t ON t.id = s.team_id
		${where}
		ORDER BY s.position, t.name`,
		params,
	);
	return (data || []).map(mapStandingRow);
}

/** Tabla anual (`v_annual_standings`): suma de las fases con counts_for_annual. */
export async function getAnnualStandings() {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return [];
	const { data } = await query<StandingRowRaw>(
		`SELECT ${STANDING_COLUMNS}, NULL::text AS group_name
		FROM v_annual_standings s
		LEFT JOIN teams t ON t.id = s.team_id
		WHERE s.season_id = $1
		ORDER BY s.position, t.name`,
		[seasonId],
	);
	return (data || []).map(mapStandingRow);
}

/**
 * Tabla de promedios (descenso) desde `relegation_season_totals`. Devuelve []
 * si no hay datos: la tarjeta oculta la pestaña.
 */
export async function getRelegationStandings() {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId) return [];
	const { data } = await query<StandingRowRaw>(
		`SELECT row_number() OVER (ORDER BY r.points::numeric / NULLIF(r.played, 0) DESC NULLS LAST, t.name) AS "position",
			r.points, r.played, 0 AS won, 0 AS drawn, 0 AS lost, 0 AS goals_for,
			0 AS goals_against, 0 AS goal_difference, '[]'::jsonb AS form,
			false AS tie_unresolved, NULL::text AS group_name,
			t.id AS team_id, t.name AS team_name, t.slug AS team_slug,
			t.short_code AS team_short_code, t.logo_url AS team_logo_url
		FROM relegation_season_totals r
		LEFT JOIN teams t ON t.id = r.team_id
		WHERE r.season_id = $1
		ORDER BY "position"`,
		[seasonId],
	);
	return (data || []).map(mapStandingRow);
}

// reason: join result shape is not worth typing
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FixtureRow = any;

export interface FixturesData {
	phase: CurrentPhase | null;
	/** Fechas (rounds) de la fase en curso, ascendentes. */
	rounds: number[];
	/** Fecha a mostrar por defecto: la ultima con partidos ya iniciados o jugados. */
	defaultRound: number | null;
	fixtures: FixtureRow[];
}

/**
 * Partidos de la fase en curso (no de toda la temporada). Si se pide `round`,
 * solo esa fecha; `rounds` siempre lista las fechas de la fase.
 */
export async function getFixtures(round?: number): Promise<FixturesData> {
	const seasonId = await getCurrentSeasonId();
	if (!seasonId)
		return { phase: null, rounds: [], defaultRound: null, fixtures: [] };
	const phase = await getCurrentPhase(seasonId);
	if (!phase)
		return { phase: null, rounds: [], defaultRound: null, fixtures: [] };

	const params: unknown[] = [phase.id];
	let where = "WHERE f.phase_id = $1";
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

	const { data: roundsData } = await query<{
		round: number;
		started: number | null;
	}>(
		`SELECT round, max(round) FILTER (WHERE status IN ('live', 'finished')) AS started
		   FROM fixtures WHERE phase_id = $1 GROUP BY round ORDER BY round`,
		[phase.id],
	);
	const rounds = (roundsData || []).map((r) => r.round);
	const started = (roundsData || [])
		.map((r) => r.started)
		.filter((r): r is number => r !== null);
	const defaultRound = started.length
		? Math.max(...started)
		: (rounds[0] ?? null);

	return {
		phase,
		rounds,
		defaultRound,
		fixtures: (data as FixtureRow[]) || [],
	};
}

/**
 * Returns the team with the most points in the annual table.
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
