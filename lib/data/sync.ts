import { cache } from "react";
import {
	DEFAULT_COMPETITION_KEY,
	getCompetitionByKey,
} from "@/lib/competitions";
import { readCachedByComp } from "./cache";
import { query } from "./query";

/**
 * Fin de la ultima sincronizacion exitosa que trajo cambios (ISO) de una
 * competencia (por defecto la LPF), o null. Las corridas sin cambios no
 * cuentan: asi el HTML del pie (y con el, cada pagina) no cambia ni paga una
 * escritura ISR cuando no hay datos nuevos.
 */
export const getLastSuccessfulSync = cache(
	async (compKey: string = DEFAULT_COMPETITION_KEY): Promise<string | null> => {
		const comp = getCompetitionByKey(compKey);
		if (!comp) return null;
		return readCachedByComp("last-sync", compKey, [], async () => {
			const { data } = await query<{ finished_at: string }>(
				`SELECT sl.finished_at FROM sync_log sl
				   JOIN leagues l ON l.id = sl.league_id
				  WHERE l.scope = $1 AND l.slug = $2
				    AND sl.status = 'success' AND sl.finished_at IS NOT NULL
				    AND COALESCE(sl.rows_inserted, 0) + COALESCE(sl.rows_updated, 0) > 0
				  ORDER BY sl.finished_at DESC
				  LIMIT 1`,
				[comp.scope, comp.leagueSlug],
			);
			return data?.[0]?.finished_at ?? null;
		});
	},
);
