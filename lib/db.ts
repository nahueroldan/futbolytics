import { Pool, types } from "pg";

/**
 * Neon Postgres access (node-postgres).
 *
 * `DATABASE_URL` must be the pooled (PgBouncer) connection string. Migrations
 * and seed scripts use `DATABASE_URL_UNPOOLED` instead.
 */

export interface DbError extends Error {
	code?: string;
}

export interface QueryResult<T> {
	data: T[] | null;
	error: DbError | null;
	count?: number;
}

export interface SingleResult<T> {
	data: T | null;
	error: DbError | null;
}

/** Error code returned by `queryOne` when no row matches (same as PostgREST). */
export const NOT_FOUND_CODE = "PGRST116";

const TIMESTAMPTZ_OID = 1184;
const TIMESTAMP_OID = 1114;
const DATE_OID = 1082;

// Return timestamps as ISO strings and dates as plain "YYYY-MM-DD" strings
// (instead of `Date` objects) so the JSON shape matches the declared types.
const typeParsers = {
	getTypeParser(oid: number, format?: "text" | "binary") {
		if (oid === TIMESTAMPTZ_OID || oid === TIMESTAMP_OID) {
			return (value: string) => new Date(value).toISOString();
		}
		if (oid === DATE_OID) {
			return (value: string) => value;
		}
		return types.getTypeParser(oid, format as "text");
	},
};

const globalForPool = globalThis as unknown as { __futbolyticsPool?: Pool };

/** Lazy singleton pool, reused across invocations (and HMR reloads in dev). */
export function getPool(): Pool {
	if (globalForPool.__futbolyticsPool) return globalForPool.__futbolyticsPool;

	const connectionString = process.env.DATABASE_URL;
	if (!connectionString) {
		throw new Error(
			"Missing DATABASE_URL environment variable (Neon pooled connection string).",
		);
	}

	const pool = new Pool({
		connectionString,
		max: 5,
		idleTimeoutMillis: 10_000,
		connectionTimeoutMillis: 10_000,
		// biome-ignore lint/suspicious/noExplicitAny: pg's `types` option has a loose type
		types: typeParsers as any,
	});
	// An idle client erroring must not crash the process.
	pool.on("error", () => {});

	globalForPool.__futbolyticsPool = pool;
	return pool;
}

function toError(err: unknown): DbError {
	return err instanceof Error ? (err as DbError) : new Error(String(err));
}

/**
 * Run a parameterized query. Never throws: failures come back in `error`
 * (same `{ data, error }` shape the repositories used with supabase-js).
 */
export async function query<T = Record<string, unknown>>(
	text: string,
	params: unknown[] = [],
): Promise<QueryResult<T>> {
	try {
		const result = await getPool().query(text, params);
		return { data: result.rows as T[], error: null };
	} catch (err) {
		return { data: null, error: toError(err) };
	}
}

/**
 * Like `query`, but returns exactly one row as `data` (supabase `.single()`
 * semantics): no row or more than one row yields `data: null` and an error.
 */
export async function queryOne<T = Record<string, unknown>>(
	text: string,
	params: unknown[] = [],
): Promise<SingleResult<T>> {
	const { data, error } = await query<T>(text, params);
	if (error) return { data: null, error };
	if (!data || data.length !== 1) {
		const err: DbError = new Error(
			data && data.length > 1
				? "Multiple rows returned, expected a single row"
				: "No rows found",
		);
		err.code = NOT_FOUND_CODE;
		return { data: null, error: err };
	}
	return { data: data[0], error: null };
}

/**
 * Run a data query plus a separate `COUNT(*)` query (first column of the first
 * row) and return `{ data, error, count }`.
 */
export async function queryPaged<T = Record<string, unknown>>(
	dataSql: string,
	dataParams: unknown[],
	countSql: string,
	countParams: unknown[],
): Promise<QueryResult<T>> {
	const [rows, total] = await Promise.all([
		query<T>(dataSql, dataParams),
		query<{ count: string }>(countSql, countParams),
	]);
	if (rows.error) return { data: null, error: rows.error };
	if (total.error) return { data: null, error: total.error };
	return {
		data: rows.data,
		error: null,
		count: Number(total.data?.[0]?.count ?? 0),
	};
}

/**
 * SQL fragment building a JSON object from a joined (nullable) table alias,
 * or NULL when the LEFT JOIN found nothing. Only pass static identifiers.
 */
export function jsonObject(
	alias: string,
	columns: string[],
	key = "id",
): string {
	const pairs = columns.map((c) => `'${c}', ${alias}.${c}`).join(", ");
	return `CASE WHEN ${alias}.${key} IS NULL THEN NULL ELSE json_build_object(${pairs}) END`;
}
