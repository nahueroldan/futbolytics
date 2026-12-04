/**
 * Vigia del sync: avisa cuando el cron NO CORRE (GitHub descarta eventos
 * programados) o cuando el ultimo `full` exitoso es viejo. Solo lee de la base
 * (dos SELECT); la apertura/cierre de issues la hace `sync-watchdog.yml` con `gh`.
 *
 * Salida: JSON en stdout y, si existe GITHUB_OUTPUT, `key=value` para el workflow.
 * Exit 1 si no puede leer la base (error de conexion/consulta o configuracion).
 */
import { appendFileSync } from "node:fs";
import { Pool } from "pg";

export type FreshnessState = "fresh" | "stale" | "no_data";

export interface Freshness {
	state: FreshnessState;
	/** Horas desde el ultimo sync (redondeo a 0,1); `null` sin datos. */
	ageHours: number | null;
	/** ISO UTC del ultimo sync; `null` sin datos. */
	lastIso: string | null;
}

const HOUR_MS = 3_600_000;

/**
 * Funcion pura. Es "stale" si la edad es >= umbral (el borde exacto cuenta como
 * viejo; asi un umbral de 0 h sirve para probar el flujo). Sin dato => `no_data`.
 * Acepta Date o string ISO/con offset: se compara siempre en epoch (UTC), sin
 * depender de la zona horaria de la maquina.
 */
export function evaluateFreshness(
	lastFinishedAt: Date | string | null | undefined,
	now: Date,
	thresholdHours: number,
): Freshness {
	if (!Number.isFinite(thresholdHours) || thresholdHours < 0) {
		throw new Error(`Umbral invalido: ${thresholdHours}`);
	}
	if (lastFinishedAt == null) {
		return { state: "no_data", ageHours: null, lastIso: null };
	}
	const last =
		lastFinishedAt instanceof Date ? lastFinishedAt : new Date(lastFinishedAt);
	if (Number.isNaN(last.getTime())) {
		throw new Error("finished_at invalido");
	}
	const ageMs = now.getTime() - last.getTime();
	return {
		state: ageMs >= thresholdHours * HOUR_MS ? "stale" : "fresh",
		ageHours: Math.round((ageMs / HOUR_MS) * 10) / 10,
		lastIso: last.toISOString(),
	};
}

export function parseThreshold(
	raw: string | undefined,
	fallback: number,
): number {
	if (raw === undefined || raw.trim() === "") return fallback;
	const n = Number(raw);
	if (!Number.isFinite(n) || n < 0) {
		throw new Error(`Umbral invalido: "${raw}"`);
	}
	return n;
}

const LAST_OK_SQL = `
SELECT max(s.finished_at) AS last
  FROM sync_log s
  JOIN leagues l ON l.id = s.league_id
 WHERE l.scope = 'ar' AND l.slug = 'liga-profesional'
   AND s.status IN ('success', 'skipped', 'partial')
   AND s.finished_at IS NOT NULL
   AND ($1::text IS NULL OR s.mode = $1)`;

async function lastOk(pool: Pool, mode: "full" | null): Promise<Date | null> {
	const { rows } = await pool.query(LAST_OK_SQL, [mode]);
	return (rows[0]?.last as Date | null) ?? null;
}

function emit(out: Record<string, string>): void {
	console.log(JSON.stringify(out));
	if (process.env.GITHUB_OUTPUT) {
		const lines = Object.entries(out).map(([k, v]) => `${k}=${v}`);
		appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
	}
}

function fail(message: string): never {
	emit({ db_error: "true" });
	console.error(message);
	process.exit(1);
}

async function main(): Promise<void> {
	let syncHours = 6;
	let fullHours = 36;
	try {
		syncHours = parseThreshold(process.env.SYNC_STALE_HOURS, 6);
		fullHours = parseThreshold(process.env.FULL_STALE_HOURS, 36);
	} catch (err) {
		fail((err as Error).message);
	}
	const url = process.env.DATABASE_URL_UNPOOLED;
	if (!url) fail("DATABASE_URL_UNPOOLED requerida");

	const pool = new Pool({
		connectionString: url,
		max: 1,
		connectionTimeoutMillis: 15_000,
	});
	let lastAny: Date | null = null;
	let lastFull: Date | null = null;
	try {
		// Solo lectura: dos SELECT, nada de escritura.
		lastAny = await lastOk(pool, null);
		lastFull = await lastOk(pool, "full");
	} catch (err) {
		// No se imprime el mensaje (puede incluir host/usuario de la URL): solo el codigo.
		const code = (err as { code?: string }).code ?? "desconocido";
		await pool.end().catch(() => undefined);
		fail(`No se pudo leer la base (codigo: ${code})`);
	}
	await pool.end().catch(() => undefined);

	const now = new Date();
	const sync = evaluateFreshness(lastAny, now, syncHours);
	const full = evaluateFreshness(lastFull, now, fullHours);
	emit({
		db_error: "false",
		sync_state: sync.state,
		sync_age_h: String(sync.ageHours ?? ""),
		sync_last: sync.lastIso ?? "",
		sync_threshold_h: String(syncHours),
		full_state: full.state,
		full_age_h: String(full.ageHours ?? ""),
		full_last: full.lastIso ?? "",
		full_threshold_h: String(fullHours),
	});
}

// Solo corre como CLI (los tests importan las funciones puras).
if (process.argv[1] && /sync-watchdog\.ts$/.test(process.argv[1])) {
	main().catch((err) => {
		console.error("Error inesperado del vigia:", (err as Error).message);
		process.exit(1);
	});
}
