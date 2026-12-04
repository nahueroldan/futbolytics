import { cache } from "react";
import type { ZonePhaseProgress } from "@/lib/analytics/champion";
import { qualifiersPerZone } from "@/lib/analytics/matches";
import {
	DEFAULT_COMPETITION_KEY,
	getCompetitionByKey,
} from "@/lib/competitions";
import { query } from "./query";
import type { Phase, PhaseKind, Season, SeasonContext } from "./types";

/**
 * Contexto de la temporada vigente: fases con partidos, fase en curso, fase de
 * zonas a mostrar y clasificados por zona. Devuelve null si no hay datos
 * (base vacia o caida): las paginas muestran un estado vacio.
 */
export const getSeasonContext = cache(
	async (
		compKey: string = DEFAULT_COMPETITION_KEY,
	): Promise<SeasonContext | null> => {
		const comp = getCompetitionByKey(compKey);
		if (!comp) return null;
		const { data: seasons } = await query<Season>(
			`SELECT s.id, s.name
			   FROM seasons s
			   JOIN leagues l ON l.id = s.league_id
			  WHERE l.slug = $1 AND s.is_current = true
			  ORDER BY EXISTS (SELECT 1 FROM fixtures f WHERE f.season_id = s.id) DESC,
			           s.year_start DESC
			  LIMIT 1`,
			[comp.leagueSlug],
		);
		const season = seasons?.[0];
		if (!season) return null;

		const { data: rows } = await query<{
			id: string;
			slug: string;
			name: string;
			kind: PhaseKind;
			starts_at: string;
		}>(
			`SELECT p.id, p.slug, p.name, p.kind, min(f.match_date) AS starts_at
			   FROM season_phases p
			   JOIN fixtures f ON f.phase_id = p.id
			  WHERE p.season_id = $1
			  GROUP BY p.id
			  ORDER BY min(f.match_date)`,
			[season.id],
		);
		const phases: Phase[] = (rows ?? []).map((r) => ({
			id: r.id,
			slug: r.slug,
			name: r.name,
			kind: r.kind,
			startsAt: r.starts_at,
		}));
		if (phases.length === 0) return null;

		const now = new Date().toISOString();
		const started = phases.filter((p) => p.startsAt <= now);
		const currentPhase = started.at(-1) ?? phases[0];

		const regularSlug = currentPhase.slug.replace(/-playoffs$/, "");
		const standingsPhase =
			phases.find((p) => p.kind === "regular" && p.slug === regularSlug) ??
			phases.find((p) => p.kind === "regular") ??
			null;

		const { data: rounds } = await query<{ slug: string; teams: number }>(
			`SELECT p.slug, count(DISTINCT t.team_id)::int AS teams
			   FROM season_phases p
			   JOIN fixtures f ON f.phase_id = p.id AND f.round = 1
			  CROSS JOIN LATERAL (VALUES (f.home_team_id), (f.away_team_id)) AS t(team_id)
			  WHERE p.season_id = $1 AND p.kind = 'playoff'
			  GROUP BY p.id
			  ORDER BY min(f.match_date) DESC`,
			[season.id],
		);
		const own = (rounds ?? []).find(
			(r) => r.slug === `${regularSlug}-playoffs`,
		);
		const firstRoundTeams = (own ?? rounds?.[0])?.teams ?? 0;

		return {
			season,
			phases,
			currentPhase,
			standingsPhase,
			qualifiersPerZone: qualifiersPerZone(firstRoundTeams),
		};
	},
);

/**
 * Avance de las fases de zonas que cuentan para la tabla anual (partidos
 * totales y finished): con eso se decide si ya hay Campeon de Liga.
 */
export const getZonePhaseProgress = cache(
	async (
		compKey: string = DEFAULT_COMPETITION_KEY,
	): Promise<ZonePhaseProgress[]> => {
		const ctx = await getSeasonContext(compKey);
		if (!ctx) return [];
		const { data } = await query<ZonePhaseProgress>(
			`SELECT p.slug, count(f.id)::int AS total,
			        (count(*) FILTER (WHERE f.status = 'finished'))::int AS finished
			   FROM season_phases p
			   JOIN fixtures f ON f.phase_id = p.id
			  WHERE p.season_id = $1 AND p.kind = 'regular' AND p.counts_for_annual
			  GROUP BY p.slug
			  ORDER BY p.slug`,
			[ctx.season.id],
		);
		return data ?? [];
	},
);
