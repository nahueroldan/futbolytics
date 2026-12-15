import { cache } from "react";
import {
	COMPETITIONS,
	type Competition,
	DEFAULT_COMPETITION_KEY,
} from "@/lib/competitions";
import { readCachedByComp, readCachedGlobal } from "./cache";
import { getCurrentSeasonIds } from "./current-seasons";
import { query } from "./query";
import { getSeasonContext } from "./season";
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

/**
 * Equipos de UNA competencia: los de `season_teams` de su temporada vigente
 * (el mismo contexto que el resto de las lecturas de la competencia), por
 * nombre. Un club que juega varias competencias aparece en cada una. Tag
 * `comp:<compKey>`; una competencia sin datos devuelve [].
 */
export const getCompetitionTeams = cache(
	async (compKey: string = DEFAULT_COMPETITION_KEY): Promise<TeamRef[]> => {
		const ctx = await getSeasonContext(compKey);
		if (!ctx) return [];
		return readCachedByComp("competition-teams", compKey, [], async () => {
			const { data } = await query<{
				id: string;
				name: string;
				slug: string;
				short_code: string | null;
			}>(
				`SELECT t.id, t.name, t.slug, t.short_code
				   FROM teams t
				   JOIN season_teams st ON st.team_id = t.id
				  WHERE st.season_id = $1
				  ORDER BY t.name`,
				[ctx.season.id],
			);
			return (data ?? []).map((t) => ({
				id: t.id,
				name: t.name,
				slug: t.slug,
				shortCode: t.short_code,
			}));
		});
	},
);

export async function getTeamBySlug(slug: string): Promise<TeamRef | null> {
	const teams = await getTeams();
	return teams.find((t) => t.slug === slug) ?? null;
}
