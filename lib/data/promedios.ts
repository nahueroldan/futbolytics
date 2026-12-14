import { cache } from "react";
import type { ZonePhaseProgress } from "@/lib/analytics/champion";
import type { SeasonTotals } from "@/lib/analytics/promedios";
import {
	buildPromediosTable,
	type PromediosData,
	type PromediosRulesInfo,
	type PromedioTeam,
} from "@/lib/analytics/promedios-table";
import { parseSeasonRules, type SeasonRulesLoose } from "@/lib/analytics/rules";
import { DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import { readCachedByComp } from "./cache";
import { query } from "./query";
import { getSeasonContext } from "./season";

/** Cuantas temporadas hacia atras mira la consulta (cota; la ventana real sale del reglamento). */
const MAX_WINDOW = 10;

/** Reglamento de la temporada; si el JSON no valida se ignora (la tabla sigue, sin zona de descenso). */
function readRules(raw: unknown): SeasonRulesLoose | null {
	try {
		return parseSeasonRules(raw, { relegation: false, playoffs: false });
	} catch {
		return null;
	}
}

/**
 * Tabla de promedios de la temporada vigente: totales de temporadas cerradas
 * (`relegation_season_totals`) + zonas de la temporada actual
 * (`v_annual_standings`, sin playoffs) + `season_rules`. El calculo y los
 * estados vacio/incompleto viven en `buildPromediosTable` (puro); aca solo se
 * lee. Cache de datos con el tag `comp:<compKey>`: lo invalida el sync.
 */
export const getPromedios = cache(
	async (compKey: string = DEFAULT_COMPETITION_KEY): Promise<PromediosData> => {
		const ctx = await getSeasonContext(compKey);
		if (!ctx) return { status: "empty" };
		const seasonId = ctx.season.id;
		return readCachedByComp(
			"promedios",
			compKey,
			[seasonId],
			async (): Promise<PromediosData> => {
				const { data: seasons } = await query<{
					year_start: number;
					league_id: string;
				}>(`SELECT year_start, league_id FROM seasons WHERE id = $1`, [
					seasonId,
				]);
				const season = seasons?.[0];
				if (!season) return { status: "empty" };
				const seasonYear = Number(season.year_start);

				const { data: ruleRows } = await query<{
					rules: unknown;
					source_url: string;
					verified_at: string | null;
				}>(
					`SELECT rules, source_url, verified_at::text AS verified_at
					   FROM season_rules WHERE season_id = $1`,
					[seasonId],
				);
				const ruleRow = ruleRows?.[0];
				const rules = ruleRow ? readRules(ruleRow.rules) : null;
				const rulesInfo: PromediosRulesInfo | null =
					ruleRow && rules?.relegation
						? {
								byPromedio: rules.relegation.by_promedio,
								byAnnual: rules.relegation.by_annual,
								sourceUrl: ruleRow.source_url,
								verifiedAt: ruleRow.verified_at,
							}
						: null;

				const { data: closed } = await query<{
					team_id: string;
					year: number;
					points: number;
					played: number;
				}>(
					`SELECT t.team_id, s.year_start AS year, t.points, t.played
					   FROM relegation_season_totals t
					   JOIN seasons s ON s.id = t.season_id
					  WHERE s.league_id = $1 AND s.year_start < $2 AND s.year_start >= $3`,
					[season.league_id, seasonYear, seasonYear - MAX_WINDOW],
				);
				const { data: current } = await query<{
					team_id: string;
					points: number;
					played: number;
					position: number;
				}>(
					`SELECT team_id, points, played, "position" FROM v_annual_standings WHERE season_id = $1`,
					[seasonId],
				);
				// Avance de la temporada para decidir si cerro (`isSeasonClosed`, puro):
				// fases de zonas con todos sus partidos y playoffs/desempates sin pendientes.
				const { data: zones } = await query<ZonePhaseProgress>(
					`SELECT p.slug, count(f.id)::int AS total,
					        (count(*) FILTER (WHERE f.status = 'finished'))::int AS finished
					   FROM season_phases p
					   JOIN fixtures f ON f.phase_id = p.id
					  WHERE p.season_id = $1 AND p.kind = 'regular' AND p.counts_for_annual
					  GROUP BY p.slug
					  ORDER BY p.slug`,
					[seasonId],
				);
				const { data: pending } = await query<{ n: number }>(
					`SELECT count(*)::int AS n
					   FROM fixtures f
					   JOIN season_phases p ON p.id = f.phase_id
					  WHERE p.season_id = $1
					    AND NOT (p.kind = 'regular' AND p.counts_for_annual)
					    AND f.status NOT IN ('finished', 'cancelled')`,
					[seasonId],
				);
				const { data: participants } = await query<{ team_id: string }>(
					`SELECT team_id FROM season_teams WHERE season_id = $1`,
					[seasonId],
				);

				const ids = [
					...new Set([
						...(participants ?? []).map((p) => p.team_id),
						...(current ?? []).map((c) => c.team_id),
					]),
				];
				const { data: teams } = await query<{
					id: string;
					name: string;
					slug: string;
					short_code: string | null;
				}>(
					`SELECT id, name, slug, short_code FROM teams WHERE id = ANY($1::uuid[])`,
					[ids],
				);

				const closedTotals: SeasonTotals[] = (closed ?? []).map((r) => ({
					teamId: r.team_id,
					seasonYear: Number(r.year),
					points: Number(r.points),
					played: Number(r.played),
				}));
				const mapped: PromedioTeam[] = (teams ?? []).map((t) => ({
					id: t.id,
					name: t.name,
					slug: t.slug,
					shortCode: t.short_code,
				}));
				return buildPromediosTable({
					seasonYear,
					rules,
					rulesInfo,
					closedTotals,
					currentTotals: (current ?? []).map((c) => ({
						teamId: c.team_id,
						points: Number(c.points),
						played: Number(c.played),
					})),
					participantIds: (participants ?? []).map((p) => p.team_id),
					teams: mapped,
					annual: (current ?? []).map((c) => ({
						teamId: c.team_id,
						position: Number(c.position),
					})),
					progress: {
						zones: zones ?? [],
						pendingOther: Number(pending?.[0]?.n ?? 0),
					},
				});
			},
		);
	},
);
