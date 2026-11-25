import { cache } from "react";
import { query } from "@/lib/db";

/** Fin de la ultima sincronizacion exitosa (ISO), o null si no hay. */
export const getLastSuccessfulSync = cache(async (): Promise<string | null> => {
	const { data } = await query<{ finished_at: string }>(
		`SELECT finished_at FROM sync_log
		  WHERE status = 'success' AND finished_at IS NOT NULL
		  ORDER BY finished_at DESC
		  LIMIT 1`,
	);
	return data?.[0]?.finished_at ?? null;
});
