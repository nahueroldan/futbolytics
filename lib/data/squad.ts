import { cache } from "react";
import { COMPETITIONS, type Competition } from "@/lib/competitions";
import {
	type PositionGroup,
	type SeasonStats,
	toPositionGroup,
} from "@/lib/ui/squad";
import { readCachedGlobal } from "./cache";
import { getCurrentSeasonIds } from "./current-seasons";
import { query } from "./query";
import type { TeamRef } from "./types";

/**
 * Plantel y alineaciones de un equipo. Todo se lee de las tablas que llena el
 * pipeline (`players`, `player_team_seasons`, `match_lineups`,
 * `match_lineup_players`); las stats de temporada NO vienen de la fuente: se
 * AGREGAN desde `match_lineup_players` de los partidos `finished` de la
 * temporada vigente de cada competencia publicada, asi que cuentan solo los
 * partidos con alineacion cargada. No se lee nacionalidad (el default 'AR' de
 * `players.nationality` es engañoso) ni foto.
 */

export interface SquadPlayer {
	id: string;
	name: string;
	/** Nombre corto de la fuente (`L. Messi`), si lo hay. */
	shortName: string | null;
	shirt: number | null;
	group: PositionGroup | null;
	/** `YYYY-MM-DD`. */
	dateOfBirth: string | null;
	heightCm: number | null;
	weightKg: number | null;
	/** null = sin partidos con alineacion cargada. */
	stats: SeasonStats | null;
}

export interface LineupPlayer {
	id: string;
	name: string;
	shortName: string | null;
	shirt: number | null;
	isStarter: boolean;
	/** 1..11 solo titulares. */
	formationPlace: number | null;
	/** Codigo fino de ESPN (G, CD-L...). */
	positionCode: string | null;
	group: PositionGroup | null;
	minutes: number | null;
	subbedInMinute: number | null;
	subbedOutMinute: number | null;
	goals: number;
	assists: number;
	yellowCards: number;
	redCards: number;
}

export interface TeamLineup {
	fixtureId: string;
	/** ISO 8601. */
	date: string;
	formation: string | null;
	rival: TeamRef;
	/** Goles del equipo y del rival (null si el partido no tiene marcador). */
	goalsFor: number | null;
	goalsAgainst: number | null;
	isHome: boolean;
	/** Titulares y suplentes que entraron (los del banco sin minutos no se incluyen). */
	players: LineupPlayer[];
}

interface SquadRaw {
	id: string;
	name: string;
	short_name: string | null;
	shirt: number | null;
	grp: string | null;
	date_of_birth: string | null;
	height_cm: number | null;
	weight_kg: number | null;
}

interface StatsRaw {
	player_id: string;
	played: number;
	starts: number;
	minutes: number;
	goals: number;
	assists: number;
	yellow: number;
	red: number;
	shots: number;
	shots_on_target: number;
	saves: number;
	fouls: number;
}

async function loadSquad(
	teamId: string,
	catalog: readonly Competition[],
): Promise<SquadPlayer[]> {
	const seasonIds = await getCurrentSeasonIds(catalog);
	const { data } = await query<SquadRaw>(
		`SELECT DISTINCT ON (p.id)
		        p.id, p.name, p.short_name,
		        COALESCE(pts.shirt_number, p.shirt_number) AS shirt,
		        COALESCE(pts.position_code, p."position") AS grp,
		        p.date_of_birth::text AS date_of_birth, p.height_cm, p.weight_kg
		   FROM player_team_seasons pts
		   JOIN players p ON p.id = pts.player_id
		   JOIN seasons s ON s.id = pts.season_id
		  WHERE pts.team_id = $1 AND pts.is_current = true
		  ORDER BY p.id, s.year_start DESC`,
		[teamId],
	);
	const players = data ?? [];
	if (players.length === 0) return [];

	const stats = new Map<string, SeasonStats>();
	if (seasonIds.length > 0) {
		const { data: rows } = await query<StatsRaw>(
			`SELECT mlp.player_id,
			        (count(*) FILTER (WHERE mlp.is_starter OR coalesce(mlp.minutes, 0) > 0))::int AS played,
			        (count(*) FILTER (WHERE mlp.is_starter))::int AS starts,
			        coalesce(sum(mlp.minutes), 0)::int AS minutes,
			        coalesce(sum(mlp.goals), 0)::int AS goals,
			        coalesce(sum(mlp.assists), 0)::int AS assists,
			        coalesce(sum(mlp.yellow_cards), 0)::int AS yellow,
			        coalesce(sum(mlp.red_cards), 0)::int AS red,
			        coalesce(sum(mlp.shots), 0)::int AS shots,
			        coalesce(sum(mlp.shots_on_target), 0)::int AS shots_on_target,
			        coalesce(sum(mlp.saves), 0)::int AS saves,
			        coalesce(sum(mlp.fouls_committed), 0)::int AS fouls
			   FROM match_lineup_players mlp
			   JOIN fixtures f ON f.id = mlp.fixture_id AND f.status = 'finished'
			  WHERE mlp.team_id = $1 AND f.season_id = ANY($2::uuid[])
			  GROUP BY mlp.player_id`,
			[teamId, seasonIds],
		);
		for (const r of rows ?? []) {
			stats.set(r.player_id, {
				played: r.played,
				starts: r.starts,
				minutes: r.minutes,
				goals: r.goals,
				assists: r.assists,
				yellowCards: r.yellow,
				redCards: r.red,
				shots: r.shots,
				shotsOnTarget: r.shots_on_target,
				saves: r.saves,
				fouls: r.fouls,
			});
		}
	}

	return players.map((p) => ({
		id: p.id,
		name: p.name,
		shortName: p.short_name,
		shirt: p.shirt,
		group: toPositionGroup(p.grp),
		dateOfBirth: p.date_of_birth,
		heightCm: p.height_cm,
		weightKg: p.weight_kg,
		stats: stats.get(p.id) ?? null,
	}));
}

interface LineupHeadRaw {
	fixture_id: string;
	match_date: string;
	formation: string | null;
	home_team_id: string;
	home_score: number | null;
	away_score: number | null;
	rid: string;
	rname: string;
	rslug: string;
	rcode: string | null;
}

interface LineupPlayerRaw {
	id: string;
	name: string;
	short_name: string | null;
	shirt: number | null;
	is_starter: boolean;
	formation_place: number | null;
	position_code: string | null;
	grp: string | null;
	minutes: number | null;
	subbed_in_minute: number | null;
	subbed_out_minute: number | null;
	goals: number;
	assists: number;
	yellow_cards: number;
	red_cards: number;
}

async function loadLastLineup(
	teamId: string,
	catalog: readonly Competition[],
): Promise<TeamLineup | null> {
	const seasonIds = await getCurrentSeasonIds(catalog);
	if (seasonIds.length === 0) return null;
	const { data: heads } = await query<LineupHeadRaw>(
		`SELECT f.id AS fixture_id, f.match_date, ml.formation, f.home_team_id,
		        f.home_score, f.away_score,
		        r.id AS rid, r.name AS rname, r.slug AS rslug, r.short_code AS rcode
		   FROM match_lineups ml
		   JOIN fixtures f ON f.id = ml.fixture_id AND f.status = 'finished'
		   JOIN teams r ON r.id = CASE WHEN f.home_team_id = ml.team_id
		                               THEN f.away_team_id ELSE f.home_team_id END
		  WHERE ml.team_id = $1 AND f.season_id = ANY($2::uuid[])
		    AND EXISTS (SELECT 1 FROM match_lineup_players x
		                 WHERE x.fixture_id = ml.fixture_id AND x.team_id = ml.team_id
		                   AND x.is_starter)
		  ORDER BY f.match_date DESC
		  LIMIT 1`,
		[teamId, seasonIds],
	);
	const head = heads?.[0];
	if (!head) return null;

	const { data: rows } = await query<LineupPlayerRaw>(
		`SELECT p.id, p.name, p.short_name,
		        COALESCE(mlp.shirt_number, p.shirt_number) AS shirt,
		        mlp.is_starter, mlp.formation_place, mlp.position_code,
		        COALESCE(mlp.position_group, p."position") AS grp,
		        mlp.minutes, mlp.subbed_in_minute, mlp.subbed_out_minute,
		        mlp.goals, mlp.assists, mlp.yellow_cards, mlp.red_cards
		   FROM match_lineup_players mlp
		   JOIN players p ON p.id = mlp.player_id
		  WHERE mlp.fixture_id = $1 AND mlp.team_id = $2
		    AND (mlp.is_starter
		         OR mlp.subbed_in_minute IS NOT NULL
		         OR coalesce(mlp.minutes, 0) > 0)
		  ORDER BY mlp.is_starter DESC, mlp.formation_place NULLS LAST,
		           mlp.subbed_in_minute NULLS LAST, mlp.shirt_number NULLS LAST`,
		[head.fixture_id, teamId],
	);
	const isHome = head.home_team_id === teamId;
	return {
		fixtureId: head.fixture_id,
		date: head.match_date,
		formation: head.formation,
		rival: {
			id: head.rid,
			name: head.rname,
			slug: head.rslug,
			shortCode: head.rcode,
		},
		goalsFor: isHome ? head.home_score : head.away_score,
		goalsAgainst: isHome ? head.away_score : head.home_score,
		isHome,
		players: (rows ?? []).map((r) => ({
			id: r.id,
			name: r.name,
			shortName: r.short_name,
			shirt: r.shirt,
			isStarter: r.is_starter,
			formationPlace: r.formation_place,
			positionCode: r.position_code,
			group: toPositionGroup(r.grp),
			minutes: r.minutes,
			subbedInMinute: r.subbed_in_minute,
			subbedOutMinute: r.subbed_out_minute,
			goals: r.goals,
			assists: r.assists,
			yellowCards: r.yellow_cards,
			redCards: r.red_cards,
		})),
	};
}

const cachedSquad = cache((teamId: string) =>
	readCachedGlobal("team-squad", COMPETITIONS, [teamId], () =>
		loadSquad(teamId, COMPETITIONS),
	),
);

const cachedLineup = cache((teamId: string) =>
	readCachedGlobal("team-last-lineup", COMPETITIONS, [teamId], () =>
		loadLastLineup(teamId, COMPETITIONS),
	),
);

/**
 * Plantel vigente del equipo (`player_team_seasons.is_current`) con las stats
 * de temporada agregadas desde las alineaciones. `[]` si no hay plantel cargado.
 * Cache: tags `teams` + `comp:<clave>` de cada competencia publicada.
 */
export function getTeamSquad(
	teamId: string,
	catalog?: readonly Competition[],
): Promise<SquadPlayer[]> {
	return catalog ? loadSquad(teamId, catalog) : cachedSquad(teamId);
}

/**
 * Ultima alineacion del equipo: el partido `finished` mas reciente de la
 * temporada vigente que tiene titulares cargados. null si no hay ninguna.
 */
export function getTeamLastLineup(
	teamId: string,
	catalog?: readonly Competition[],
): Promise<TeamLineup | null> {
	return catalog ? loadLastLineup(teamId, catalog) : cachedLineup(teamId);
}
