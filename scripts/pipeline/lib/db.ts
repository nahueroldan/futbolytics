import { Pool, type PoolClient } from "pg";

export function getPool(url?: string): Pool {
	const connectionString = url ?? process.env.DATABASE_URL_UNPOOLED;
	if (!connectionString) throw new Error("DATABASE_URL_UNPOOLED requerida");
	return new Pool({ connectionString, max: 2 });
}

/**
 * Ejecuta `fn` dentro de una transaccion todo-o-nada. Cualquier error (SQL o no)
 * hace ROLLBACK y se propaga: nunca se traga.
 */
export async function withTransaction<T>(
	pool: Pool,
	fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
	const client = await pool.connect();
	try {
		await client.query("BEGIN");
		let result: T;
		try {
			result = await fn(client);
		} catch (error) {
			await client.query("ROLLBACK").catch(() => undefined);
			throw error;
		}
		await client.query("COMMIT");
		return result;
	} finally {
		client.release();
	}
}
