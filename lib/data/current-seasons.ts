import { COMPETITIONS, type Competition } from "@/lib/competitions";
import { readCachedGlobal } from "./cache";
import { query } from "./query";

/**
 * Ids de la temporada vigente de cada competencia PUBLICADA (`status: 'live'`)
 * del catalogo. Mismo criterio que `getSeasonContext`: entre las `is_current`
 * de una liga, la que tiene fixtures y la mas nueva. `catalog` es inyectable
 * para tests; las competencias en `preview` nunca cuentan.
 */
export function getCurrentSeasonIds(
	catalog: readonly Competition[] = COMPETITIONS,
): Promise<string[]> {
	return readCachedGlobal("current-season-ids", catalog, [], () =>
		loadCurrentSeasonIds(catalog),
	);
}

async function loadCurrentSeasonIds(
	catalog: readonly Competition[],
): Promise<string[]> {
	const live = catalog.filter((c) => c.status === "live");
	if (live.length === 0) return [];
	const { data } = await query<{ id: string }>(
		`SELECT DISTINCT ON (l.id) s.id
		   FROM seasons s
		   JOIN leagues l ON l.id = s.league_id
		   JOIN unnest($1::text[], $2::text[]) AS c(scope, slug)
		     ON c.scope = l.scope AND c.slug = l.slug
		  WHERE s.is_current = true
		  ORDER BY l.id,
		           EXISTS (SELECT 1 FROM fixtures f WHERE f.season_id = s.id) DESC,
		           s.year_start DESC`,
		[live.map((c) => c.scope), live.map((c) => c.leagueSlug)],
	);
	return (data ?? []).map((r) => r.id);
}
