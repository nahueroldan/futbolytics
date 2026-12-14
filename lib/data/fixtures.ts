import { cache } from "react";
import {
	COMPETITIONS,
	type Competition,
	competitionKeyOfLeague,
	DEFAULT_COMPETITION_KEY,
	getCompetitionByKey,
} from "@/lib/competitions";
import { readCachedByComp, readCachedGlobal } from "./cache";
import { getCurrentSeasonIds } from "./current-seasons";
import { query } from "./query";
import { getSeasonContext } from "./season";
import type { Match, PhaseKind } from "./types";

interface Raw {
	id: string;
	match_date: string;
	round: number;
	status: Match["status"];
	home_score: number | null;
	away_score: number | null;
	home_penalties: number | null;
	away_penalties: number | null;
	leg: number | null;
	tie_key: string | null;
	phase_slug: string;
	phase_kind: PhaseKind;
	comp_scope: string;
	comp_slug: string;
	hid: string;
	hname: string;
	hslug: string;
	hcode: string | null;
	aid: string;
	aname: string;
	aslug: string;
	acode: string | null;
}

const SELECT = `SELECT f.id, f.match_date, f.round, f.status, f.home_score, f.away_score,
	f.home_penalties, f.away_penalties, f.leg, f.tie_key,
	p.slug AS phase_slug, p.kind AS phase_kind,
	lg.scope AS comp_scope, lg.slug AS comp_slug,
	h.id AS hid, h.name AS hname, h.slug AS hslug, h.short_code AS hcode,
	a.id AS aid, a.name AS aname, a.slug AS aslug, a.short_code AS acode
	FROM fixtures f
	JOIN season_phases p ON p.id = f.phase_id
	JOIN seasons sn ON sn.id = f.season_id
	JOIN leagues lg ON lg.id = sn.league_id
	JOIN teams h ON h.id = f.home_team_id
	JOIN teams a ON a.id = f.away_team_id`;

function map(r: Raw): Match {
	return {
		id: r.id,
		date: r.match_date,
		round: r.round,
		status: r.status,
		homeScore: r.home_score,
		awayScore: r.away_score,
		homePenalties: r.home_penalties,
		awayPenalties: r.away_penalties,
		leg: r.leg,
		tieKey: r.tie_key,
		homeId: r.hid,
		awayId: r.aid,
		phaseSlug: r.phase_slug,
		phaseKind: r.phase_kind,
		competitionKey: competitionKeyOfLeague(r.comp_scope, r.comp_slug),
		home: { id: r.hid, name: r.hname, slug: r.hslug, shortCode: r.hcode },
		away: { id: r.aid, name: r.aname, slug: r.aslug, shortCode: r.acode },
	};
}

export interface FixtureIndexPhase {
	slug: string;
	rounds: number[];
	/** Fecha a mostrar por defecto: la primera con partidos sin jugar, o la ultima. */
	defaultRound: number;
}

/** Fases con sus fechas (rounds derivados), para navegacion y `generateStaticParams`. */
export const getFixtureIndex = cache(
	async (
		compKey: string = DEFAULT_COMPETITION_KEY,
	): Promise<FixtureIndexPhase[]> => {
		const ctx = await getSeasonContext(compKey);
		if (!ctx) return [];
		const data = await readCachedByComp(
			"fixture-index",
			compKey,
			[],
			async () => {
				const res = await query<{
					slug: string;
					round: number;
					pending: number;
				}>(
					`SELECT p.slug, f.round,
				        count(*) FILTER (WHERE f.status <> 'finished')::int AS pending
				   FROM fixtures f
				   JOIN season_phases p ON p.id = f.phase_id
				  WHERE f.season_id = $1
				  GROUP BY p.slug, f.round
				  ORDER BY p.slug, f.round`,
					[ctx.season.id],
				);
				return res.data ?? [];
			},
		);
		const bySlug = new Map<string, { round: number; pending: number }[]>();
		for (const r of data ?? []) {
			bySlug.set(r.slug, [...(bySlug.get(r.slug) ?? []), r]);
		}
		return ctx.phases.map((p) => {
			const rows = bySlug.get(p.slug) ?? [];
			const rounds = rows.map((r) => r.round);
			const defaultRound =
				rows.find((r) => r.pending > 0)?.round ?? rounds.at(-1) ?? 1;
			return { slug: p.slug, rounds, defaultRound };
		});
	},
);

/** Partidos de una fase y fecha. */
export async function getRoundMatches(
	phaseSlug: string,
	round: number,
	compKey: string = DEFAULT_COMPETITION_KEY,
): Promise<Match[]> {
	const ctx = await getSeasonContext(compKey);
	if (!ctx) return [];
	return readCachedByComp(
		"round-matches",
		compKey,
		[phaseSlug, round],
		async () => {
			const { data } = await query<Raw>(
				`${SELECT}
		  WHERE f.season_id = $1 AND p.slug = $2 AND f.round = $3
		  ORDER BY f.match_date, h.name`,
				[ctx.season.id, phaseSlug, round],
			);
			return (data ?? []).map(map);
		},
	);
}

/** Dias (YYYY-MM-DD, zona horaria de la competencia) con al menos un partido, ascendente. */
export const getFixtureDays = cache(
	async (compKey: string = DEFAULT_COMPETITION_KEY): Promise<string[]> => {
		const comp = getCompetitionByKey(compKey);
		const ctx = await getSeasonContext(compKey);
		if (!comp || !ctx) return [];
		return readCachedByComp("fixture-days", compKey, [], async () => {
			const { data } = await query<{ day: string }>(
				`SELECT DISTINCT to_char(f.match_date AT TIME ZONE $2, 'YYYY-MM-DD') AS day
			   FROM fixtures f
			  WHERE f.season_id = $1
			  ORDER BY day`,
				[ctx.season.id, comp.timeZone],
			);
			return (data ?? []).map((r) => r.day);
		});
	},
);

/** Partidos de un dia (zona horaria de la competencia), de todas las fases. */
export async function getDayMatches(
	day: string,
	compKey: string = DEFAULT_COMPETITION_KEY,
): Promise<Match[]> {
	const comp = getCompetitionByKey(compKey);
	const ctx = await getSeasonContext(compKey);
	if (!comp || !ctx) return [];
	return readCachedByComp("day-matches", compKey, [day], async () => {
		const { data } = await query<Raw>(
			`${SELECT}
		  WHERE f.season_id = $1
		    AND (f.match_date AT TIME ZONE $3)::date = $2::date
		  ORDER BY f.match_date, h.name`,
			[ctx.season.id, day, comp.timeZone],
		);
		return (data ?? []).map(map);
	});
}

/** Todos los partidos de la temporada vigente (para resumenes de equipos). */
export const getSeasonMatches = cache(
	async (compKey: string = DEFAULT_COMPETITION_KEY): Promise<Match[]> => {
		const ctx = await getSeasonContext(compKey);
		if (!ctx) return [];
		return readCachedByComp("season-matches", compKey, [], async () => {
			const { data } = await query<Raw>(
				`${SELECT}
			  WHERE f.season_id = $1
			  ORDER BY f.match_date`,
				[ctx.season.id],
			);
			return (data ?? []).map(map);
		});
	},
);

/** Ultimos resultados de la temporada, del mas reciente al mas viejo. */
export async function getRecentResults(
	limit: number,
	compKey: string = DEFAULT_COMPETITION_KEY,
): Promise<Match[]> {
	const ctx = await getSeasonContext(compKey);
	if (!ctx) return [];
	return readCachedByComp("recent-results", compKey, [limit], async () => {
		const { data } = await query<Raw>(
			`${SELECT}
		  WHERE f.season_id = $1 AND f.status = 'finished'
		  ORDER BY f.match_date DESC
		  LIMIT $2`,
			[ctx.season.id, limit],
		);
		return (data ?? []).map(map);
	});
}

/** Proximos partidos sin jugar, en orden cronologico. */
export async function getUpcomingMatches(
	limit: number,
	compKey: string = DEFAULT_COMPETITION_KEY,
): Promise<Match[]> {
	const ctx = await getSeasonContext(compKey);
	if (!ctx) return [];
	return readCachedByComp("upcoming-matches", compKey, [limit], async () => {
		const { data } = await query<Raw>(
			`${SELECT}
		  WHERE f.season_id = $1 AND f.status IN ('scheduled', 'live', 'postponed')
		  ORDER BY f.match_date
		  LIMIT $2`,
			[ctx.season.id, limit],
		);
		return (data ?? []).map(map);
	});
}

/**
 * Todos los partidos de un equipo en las temporadas vigentes de TODAS las
 * competencias publicadas (`live`), cronologicos. Cada partido trae su
 * `competitionKey`. `catalog` es inyectable para tests.
 */
export async function getTeamMatches(
	teamId: string,
	catalog: readonly Competition[] = COMPETITIONS,
): Promise<Match[]> {
	return readCachedGlobal("team-matches", catalog, [teamId], async () => {
		const seasonIds = await getCurrentSeasonIds(catalog);
		if (seasonIds.length === 0) return [];
		const { data } = await query<Raw>(
			`${SELECT}
		  WHERE f.season_id = ANY($1::uuid[])
		    AND (f.home_team_id = $2 OR f.away_team_id = $2)
		  ORDER BY f.match_date`,
			[seasonIds, teamId],
		);
		return (data ?? []).map(map);
	});
}

/**
 * Partidos entre dos equipos en las temporadas vigentes de todas las
 * competencias publicadas (solo la temporada actual por ahora), del mas
 * reciente al mas viejo. Cada partido trae su `competitionKey`.
 */
export async function getHeadToHeadMatches(
	teamA: string,
	teamB: string,
	catalog: readonly Competition[] = COMPETITIONS,
): Promise<Match[]> {
	return readCachedGlobal("h2h-matches", catalog, [teamA, teamB], async () => {
		const seasonIds = await getCurrentSeasonIds(catalog);
		if (seasonIds.length === 0) return [];
		const { data } = await query<Raw>(
			`${SELECT}
		  WHERE f.season_id = ANY($1::uuid[])
		    AND ((f.home_team_id = $2 AND f.away_team_id = $3)
		      OR (f.home_team_id = $3 AND f.away_team_id = $2))
		  ORDER BY f.match_date DESC`,
			[seasonIds, teamA, teamB],
		);
		return (data ?? []).map(map);
	});
}
