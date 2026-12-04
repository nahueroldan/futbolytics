import { cache } from "react";
import { COMPETITIONS, type Competition } from "@/lib/competitions";
import { readCachedGlobal } from "./cache";
import { getCurrentSeasonIds } from "./current-seasons";
import { query } from "./query";
import type { TeamRef } from "./types";

async function loadTeams(catalog: readonly Competition[]): Promise<TeamRef[]> {
	const seasonIds = await getCurrentSeasonIds(catalog);
	if (seasonIds.length === 0) return [];
	const { data } = await query<{
		id: string;
		name: string;
		slug: string;
		short_code: string | null;
	}>(
		`SELECT t.id, t.name, t.slug, t.short_code
		   FROM teams t
		  WHERE EXISTS (
		    SELECT 1 FROM season_teams st
		     WHERE st.team_id = t.id AND st.season_id = ANY($1::uuid[]))
		  ORDER BY t.name`,
		[seasonIds],
	);
	return (data ?? []).map((t) => ({
		id: t.id,
		name: t.name,
		slug: t.slug,
		shortCode: t.short_code,
	}));
}

const cachedTeams = cache(() =>
	readCachedGlobal("teams", COMPETITIONS, [], () => loadTeams(COMPETITIONS)),
);

/**
 * Equipos que participan en la temporada vigente de alguna competencia
 * PUBLICADA (`status: 'live'`), via `season_teams`, por nombre. Un equipo que
 * solo juega una competencia en `preview` no aparece. `catalog` es inyectable
 * para tests; sin el, se usa el catalogo real con cache por request.
 */
export function getTeams(catalog?: readonly Competition[]): Promise<TeamRef[]> {
	return catalog ? loadTeams(catalog) : cachedTeams();
}

export async function getTeamBySlug(slug: string): Promise<TeamRef | null> {
	const teams = await getTeams();
	return teams.find((t) => t.slug === slug) ?? null;
}
