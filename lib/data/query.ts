import { type QueryResult, query as rawQuery } from "@/lib/db";

/**
 * Consulta para la capa de datos de las paginas. Si la base falla en runtime
 * lanza el error: asi una regeneracion ISR fallida conserva la ultima pagina
 * buena en vez de cachear 6 horas un estado vacio. Durante el build se mantiene
 * el comportamiento tolerante (sin base, las paginas se generan vacias).
 */
export async function query<T = Record<string, unknown>>(
	text: string,
	params: unknown[] = [],
): Promise<QueryResult<T>> {
	const result = await rawQuery<T>(text, params);
	if (result.error && process.env.NEXT_PHASE !== "phase-production-build") {
		throw result.error;
	}
	return result;
}
