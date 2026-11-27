import { cache } from "react";
import { query } from "./query";

/**
 * Fin de la ultima sincronizacion exitosa que trajo cambios (ISO), o null.
 * Las corridas sin cambios no cuentan: asi el HTML del pie (y con el, cada
 * pagina) no cambia ni paga una escritura ISR cuando no hay datos nuevos.
 */
export const getLastSuccessfulSync = cache(async (): Promise<string | null> => {
	const { data } = await query<{ finished_at: string }>(
		`SELECT finished_at FROM sync_log
		  WHERE status = 'success' AND finished_at IS NOT NULL
		    AND COALESCE(rows_inserted, 0) + COALESCE(rows_updated, 0) > 0
		  ORDER BY finished_at DESC
		  LIMIT 1`,
	);
	return data?.[0]?.finished_at ?? null;
});
