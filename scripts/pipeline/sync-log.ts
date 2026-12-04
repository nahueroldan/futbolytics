import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Pool } from "pg";

export type SyncMode = "results" | "full" | "backfill" | "roster" | "lineups";
export type SyncStatus =
	| "success"
	| "partial"
	| "skipped"
	| "failed"
	| "schema_error"
	| "invariant_error";

export const ARTIFACTS_DIR = "sync-artifacts";

/** Inserta la fila 'running'. Va fuera de la transaccion de escritura. */
export async function startSync(
	pool: Pool,
	mode: SyncMode,
	league: { id: string; syncSource: string },
): Promise<string> {
	const { rows } = await pool.query(
		`INSERT INTO sync_log (source, status, mode, league_id) VALUES ($1, 'running', $2, $3) RETURNING id`,
		[league.syncSource, mode, league.id],
	);
	return rows[0].id as string;
}

export interface FinishInfo {
	status: SyncStatus;
	inserted?: number;
	updated?: number;
	errorMessage?: string | null;
	payloadHash?: string | null;
	warnings?: string[];
	sourceUsed?: string | null;
}

export async function finishSync(
	pool: Pool,
	id: string,
	info: FinishInfo,
): Promise<void> {
	await pool.query(
		`UPDATE sync_log
		    SET finished_at = now(), status = $2, rows_inserted = $3, rows_updated = $4,
		        error_message = $5, payload_hash = $6, warnings = $7::jsonb, source_used = $8
		  WHERE id = $1`,
		[
			id,
			info.status,
			info.inserted ?? 0,
			info.updated ?? 0,
			info.errorMessage ?? null,
			info.payloadHash ?? null,
			JSON.stringify(info.warnings ?? []),
			info.sourceUsed ?? null,
		],
	);
}

export function hashPayloads(payloads: unknown[]): string {
	return createHash("sha256").update(JSON.stringify(payloads)).digest("hex");
}

/** Guarda el payload crudo en una carpeta ignorada por git; devuelve la ruta. */
export function saveArtifact(
	source: string,
	raw: unknown,
	dir = ARTIFACTS_DIR,
): string {
	mkdirSync(dir, { recursive: true });
	const file = path.join(
		dir,
		`${source}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
	);
	writeFileSync(file, JSON.stringify(raw, null, 2));
	return file;
}
