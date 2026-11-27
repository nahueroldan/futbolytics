import { type QueryResult, query as rawQuery } from "@/lib/db";

/**
 * Consulta para la capa de datos de las paginas. Si la base falla en runtime
 * lanza el error: asi una regeneracion ISR fallida conserva la ultima pagina
 * buena en vez de cachear 6 horas un estado vacio. En el CI (sin base) el build
 * se mantiene tolerante y genera paginas vacias; en Vercel (VERCEL=1) tambien
 * falla: un deploy con la base caida no debe publicar paginas vacias por 6 h.
 */
export async function query<T = Record<string, unknown>>(
	text: string,
	params: unknown[] = [],
): Promise<QueryResult<T>> {
	const result = await rawQuery<T>(text, params);
	const tolerant =
		process.env.NEXT_PHASE === "phase-production-build" &&
		process.env.VERCEL !== "1";
	if (result.error && !tolerant) {
		throw result.error;
	}
	return result;
}
