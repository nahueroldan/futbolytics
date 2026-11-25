import type { PoolClient } from "pg";
import { Pool } from "pg";

export function getPool(): Pool {
	const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
	if (!url) throw new Error("DATABASE_URL_UNPOOLED (or DATABASE_URL) required");
	return new Pool({ connectionString: url });
}

export async function withTransaction<T>(
	client: PoolClient,
	fn: () => Promise<T>,
): Promise<T> {
	await client.query("BEGIN");
	try {
		const result = await fn();
		await client.query("COMMIT");
		return result;
	} catch (error) {
		await client.query("ROLLBACK");
		throw error;
	}
}

export async function logSyncStart(
	client: PoolClient,
	source: string,
): Promise<string> {
	const { rows } = await client.query(
		`INSERT INTO sync_log (source, status) VALUES ($1, 'running') RETURNING id`,
		[source],
	);
	return rows[0].id;
}

export async function logSyncEnd(
	client: PoolClient,
	syncId: string,
	status: string,
	inserted: number,
	updated: number,
	errorMessage?: string,
): Promise<void> {
	await client.query(
		`UPDATE sync_log SET finished_at = now(), status = $2, rows_inserted = $3, rows_updated = $4, error_message = $5 WHERE id = $1`,
		[syncId, status, inserted, updated, errorMessage || null],
	);
}
