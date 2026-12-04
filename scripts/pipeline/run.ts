import dotenv from "dotenv";
import type { Pool } from "pg";
import { checkSnapshotInvariants, mappableRatio } from "./invariants";
import { getPool, withTransaction } from "./lib/db";
import { HttpClient } from "./lib/http";
import { reconcileStandings } from "./reconcile";
import { espnAdapter } from "./sources/espn";
import { promiedosAdapter } from "./sources/promiedos";
import {
	type SnapshotContext,
	type SourceAdapter,
	SourceError,
	type SourceName,
	type SourceSnapshot,
} from "./sources/types";
import {
	finishSync,
	hashPayloads,
	type SyncMode,
	type SyncStatus,
	saveArtifact,
	startSync,
} from "./sync-log";
import {
	applyMatchEvents,
	applySnapshot,
	type WritePolicy,
	type WriteResult,
} from "./write";

export interface RunOptions {
	mode: SyncMode;
	seasonYear?: number;
	/**
	 * Solo backfill: si Promiedos no entrega, permite que ESPN CREE partidos aunque
	 * Promiedos siga activo y la falla todavia no sea persistente. Excepcion
	 * explicita a la politica de respaldo (update-only), pensada para la carga
	 * inicial. Con Promiedos desactivado o caido de forma persistente, ESPN ya es
	 * primaria completa y no hace falta.
	 */
	espnBootstrap?: boolean;
}

export interface RunDeps {
	pool: Pool;
	http: HttpClient;
	adapters: Record<SourceName, SourceAdapter>;
	env: Record<string, string | undefined>;
	now: () => Date;
	log: (msg: string) => void;
	artifactsDir?: string;
	fetchImpl?: typeof fetch;
}

export interface RunOutcome {
	status: SyncStatus;
	exitCode: number;
	syncId: string;
	sourceUsed: string | null;
	inserted: number;
	updated: number;
	warnings: string[];
	reconcile?: { compared: number; mismatches: number };
}

async function resolveSeasonYear(
	pool: Pool,
	requested?: number,
): Promise<number> {
	if (requested) return requested;
	const { rows } = await pool.query(
		`SELECT s.year_start FROM seasons s JOIN leagues l ON l.id = s.league_id
		  WHERE l.slug = 'liga-profesional' AND s.is_current ORDER BY s.year_start DESC LIMIT 1`,
	);
	if (rows.length === 0)
		throw new Error("no hay temporada actual (correr db:seed)");
	return rows[0].year_start as number;
}

/** results: hay algo que consultar si hay partidos entre now-4h y now, o pasados sin resultado. */
export async function hasPendingMatches(
	pool: Pool,
	seasonYear: number,
	now: Date,
): Promise<boolean> {
	const { rows } = await pool.query(
		`SELECT EXISTS (
		   SELECT 1 FROM fixtures f JOIN seasons s ON s.id = f.season_id JOIN leagues l ON l.id = s.league_id
		    WHERE l.slug = 'liga-profesional' AND s.year_start = $1
		      AND f.match_date <= $2
		      AND (f.match_date >= $2::timestamptz - interval '4 hours' OR f.status IN ('scheduled', 'live'))
		 ) AS pending`,
		[seasonYear, now.toISOString()],
	);
	return rows[0].pending as boolean;
}

/** Torneo (apertura/clausura) de la fase con el partido mas cercano a `now`, solo de la liga dada. */
export async function detectTournament(
	pool: Pool,
	seasonYear: number,
	now: Date,
	leagueSlug = "liga-profesional",
): Promise<"apertura" | "clausura"> {
	const { rows } = await pool.query(
		`SELECT p.slug FROM fixtures f JOIN season_phases p ON p.id = f.phase_id
		   JOIN seasons s ON s.id = f.season_id
		   JOIN leagues l ON l.id = s.league_id
		  WHERE s.year_start = $1 AND l.slug = $3
		  ORDER BY abs(extract(epoch FROM (f.match_date - $2::timestamptz))) LIMIT 1`,
		[seasonYear, now.toISOString(), leagueSlug],
	);
	return rows[0]?.slug?.startsWith("clausura") ? "clausura" : "apertura";
}

/** Porcentaje minimo de partidos con ambos equipos mapeables para confiar en una fuente. */
export const MIN_MAPPABLE_RATIO = 0.8;
/** Corridas consecutivas con Promiedos sin entregar a partir de las cuales la falla es persistente. */
export const PERSISTENT_FAILURE_RUNS = 3;

/** Promiedos esta desactivado por configuracion (`SOURCE_PROMIEDOS_ENABLED=false|0`). */
export function isPromiedosDisabled(
	env: Record<string, string | undefined>,
): boolean {
	const v = env.SOURCE_PROMIEDOS_ENABLED?.trim().toLowerCase();
	return v === "false" || v === "0";
}

/**
 * Falla persistente de Promiedos: las ultimas N corridas que consultaron fuentes
 * (excluye skipped/running) terminaron usando ESPN, es decir Promiedos no entrego.
 */
export async function isPromiedosPersistentlyDown(
	pool: Pool,
	currentSyncId: string,
	runs = PERSISTENT_FAILURE_RUNS,
): Promise<boolean> {
	const { rows } = await pool.query(
		`SELECT source_used FROM sync_log
		  WHERE id <> $1 AND status NOT IN ('skipped', 'running')
		  ORDER BY started_at DESC LIMIT $2`,
		[currentSyncId, runs],
	);
	return rows.length === runs && rows.every((r) => r.source_used === "espn");
}

function describeError(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}

export async function runSync(
	opts: RunOptions,
	deps: RunDeps,
): Promise<RunOutcome> {
	const { pool, log } = deps;
	const syncId = await startSync(pool, opts.mode);
	const warnings: string[] = [];
	let sourceUsed: string | null = null;
	let hash: string | null = null;
	const totals = { inserted: 0, updated: 0 };

	const finish = async (
		status: SyncStatus,
		exitCode: number,
		extra: { errorMessage?: string; reconcile?: RunOutcome["reconcile"] } = {},
	): Promise<RunOutcome> => {
		await finishSync(pool, syncId, {
			status,
			inserted: totals.inserted,
			updated: totals.updated,
			errorMessage: extra.errorMessage ?? null,
			payloadHash: hash,
			warnings,
			sourceUsed,
		});
		log(
			`sync ${syncId}: ${status} (${sourceUsed ?? "sin fuente"}) +${totals.inserted} ~${totals.updated}`,
		);
		return {
			status,
			exitCode,
			syncId,
			sourceUsed,
			...totals,
			warnings,
			reconcile: extra.reconcile,
		};
	};

	try {
		const seasonYear = await resolveSeasonYear(pool, opts.seasonYear);
		const now = deps.now();

		if (
			opts.mode === "results" &&
			!(await hasPendingMatches(pool, seasonYear, now))
		) {
			warnings.push(
				"sin partidos en la ventana ni pasados sin resultado: no se hicieron requests",
			);
			return await finish("skipped", 0);
		}

		const ctx: SnapshotContext = {
			http: deps.http,
			seasonYear,
			withStandings: opts.mode !== "results",
			tournament: await detectTournament(pool, seasonYear, now),
			now,
		};

		const fetchValidated = async (
			name: SourceName,
		): Promise<SourceSnapshot> => {
			const snap = await deps.adapters[name].fetchSnapshot(ctx);
			const inv = checkSnapshotInvariants(snap);
			if (inv.errors.length)
				throw new SourceError(
					"invariant_error",
					`${name}: invariantes violados`,
					name,
					snap.raw[0],
					inv.errors,
				);
			// Un snapshot que casi no se puede mapear se trata como fallo de la fuente.
			const mapped = new Set(
				(
					await pool.query(
						`SELECT external_id FROM source_mappings WHERE source = $1 AND entity_type = 'team'`,
						[name],
					)
				).rows.map((r) => r.external_id as string),
			);
			const cov = mappableRatio(snap, mapped);
			if (cov.ratio < MIN_MAPPABLE_RATIO)
				throw new SourceError(
					"low_coverage",
					`${name}: solo ${cov.mappable}/${cov.total} partidos con equipos mapeados (${Math.round(cov.ratio * 100)}% < ${MIN_MAPPABLE_RATIO * 100}%)`,
					name,
				);
			return snap;
		};
		const noteFailure = (name: SourceName, e: unknown) => {
			if (e instanceof SourceError) {
				warnings.push(`${name}: ${e.kind}: ${e.message}`);
				for (const issue of e.issues.slice(0, 5))
					warnings.push(`${name}: ${issue}`);
				if (e.raw !== undefined) {
					const file = saveArtifact(name, e.raw, deps.artifactsDir);
					warnings.push(`${name}: payload crudo guardado en ${file}`);
				}
			} else warnings.push(`${name}: fallo: ${describeError(e)}`);
		};
		const write = (
			snap: SourceSnapshot,
			policy: WritePolicy,
		): Promise<WriteResult> =>
			withTransaction(pool, async (client) => {
				const res = await applySnapshot(client, snap, { policy, seasonYear });
				// Goles y tarjetas (solo ESPN los informa) en la misma transaccion.
				const ev = await applyMatchEvents(client, snap, { seasonYear });
				if (ev.fixtures > 0)
					res.warnings.push(
						`detalle: ${ev.events} evento(s) en ${ev.fixtures} partido(s)${ev.skipped ? `, ${ev.skipped} omitidos por equipo sin mapping` : ""}`,
					);
				return res;
			});

		const snapshots: SourceSnapshot[] = [];
		let schemaFailure = false;
		let primaryError: unknown;
		let exitCode = 0;
		let status: SyncStatus = "success";

		// 1. Fuente primaria: Promiedos (salvo que este desactivada).
		const promiedosOff = isPromiedosDisabled(deps.env);
		let primary: SourceSnapshot | null = null;
		if (promiedosOff) {
			primaryError = new Error("desactivada (SOURCE_PROMIEDOS_ENABLED=false)");
			warnings.push("promiedos: desactivado por SOURCE_PROMIEDOS_ENABLED");
		} else {
			try {
				primary = await fetchValidated("promiedos");
			} catch (e) {
				primaryError = e;
				noteFailure("promiedos", e);
				if (
					e instanceof SourceError &&
					(e.kind === "schema_error" || e.kind === "invariant_error")
				)
					schemaFailure = true;
			}
		}

		if (primary) {
			const res = await write(primary, "primary");
			snapshots.push(primary);
			sourceUsed = "promiedos";
			hash = hashPayloads(primary.raw);
			totals.inserted += res.inserted;
			totals.updated += res.updated;
			warnings.push(
				...primary.warnings,
				...res.warnings.map((w) => `write: ${w}`),
			);
			if (opts.mode === "full") {
				// 2. ESPN solo verifica (scores finished y kickoff contra lo guardado).
				try {
					const espn = await fetchValidated("espn");
					const v = await write(espn, "verify-only");
					snapshots.push(espn);
					warnings.push(...v.warnings.map((w) => `verify espn: ${w}`));
					if (v.conflicts)
						warnings.push(
							`score_conflict: ${v.conflicts} partido(s) con conflicto entre fuentes`,
						);
				} catch (e) {
					noteFailure("espn", e);
				}
			}
		} else {
			// 3. ESPN. Es primaria completa (crea y reprograma) si Promiedos esta
			// desactivado o cae de forma persistente, o con --espn-bootstrap en backfill;
			// si no, es respaldo: actualiza partidos existentes y no crea.
			let espn: SourceSnapshot;
			try {
				espn = await fetchValidated("espn");
			} catch (e) {
				noteFailure("espn", e);
				if (
					e instanceof SourceError &&
					(e.kind === "schema_error" || e.kind === "invariant_error")
				)
					schemaFailure = true;
				const failStatus: SyncStatus = schemaFailure
					? "schema_error"
					: "failed";
				return await finish(failStatus, 1, {
					errorMessage: `ninguna fuente disponible (promiedos: ${describeError(primaryError)}; espn: ${describeError(e)})`,
				});
			}
			const persistent =
				!promiedosOff && (await isPromiedosPersistentlyDown(pool, syncId));
			const full =
				promiedosOff ||
				persistent ||
				(opts.mode === "backfill" && opts.espnBootstrap === true);
			const policy: WritePolicy = full ? "primary" : "update-only";
			warnings.push(
				promiedosOff
					? "promiedos desactivado: espn es la fuente primaria (crea y reprograma)"
					: persistent
						? `promiedos sin entregar en las ultimas ${PERSISTENT_FAILURE_RUNS} corridas: espn es la fuente primaria`
						: `promiedos no disponible: se usa espn con politica ${policy}`,
			);
			const res = await write(espn, policy);
			snapshots.push(espn);
			sourceUsed = "espn";
			hash = hashPayloads(espn.raw);
			totals.inserted += res.inserted;
			totals.updated += res.updated;
			warnings.push(
				...espn.warnings,
				...res.warnings.map((w) => `write: ${w}`),
			);
			if (res.skippedNew > 0) {
				warnings.push(
					`espn (solo actualiza): ${res.skippedNew} partido(s) nuevos no creados`,
				);
				// En full un partido nuevo sin crear es una alerta (exit 2).
				if (opts.mode === "full") {
					status = "partial";
					exitCode = 2;
				}
			}
		}

		// 4. Reconciliacion (full/backfill).
		let reconcile: RunOutcome["reconcile"];
		if (opts.mode !== "results") {
			const rec = await withTransaction(pool, (client) =>
				reconcileStandings(client, seasonYear, snapshots),
			);
			reconcile = { compared: rec.compared, mismatches: rec.mismatches.length };
			if (rec.compared === 0)
				warnings.push(
					"reconcile: ninguna fuente entrego standings para comparar",
				);
			if (rec.mismatches.length > 0) {
				status = "partial";
				exitCode = 2;
				warnings.push(
					`standings_mismatch: ${rec.mismatches.length} equipo(s) con puntos o PJ distintos a la fuente`,
				);
				for (const m of rec.mismatches.slice(0, 10))
					warnings.push(
						`standings_mismatch ${m.phase} ${m.source}:${m.teamExtId} derivado ${m.derived.points}pts/${m.derived.played}PJ vs fuente ${m.reported.points}pts/${m.reported.played}PJ`,
					);
			}
		}

		await revalidate(deps, warnings, totals.inserted + totals.updated);
		return await finish(status, exitCode, { reconcile });
	} catch (e) {
		// Cualquier error (SQL incluido) aborta la corrida y queda en 'failed'.
		return await finish("failed", 1, { errorMessage: describeError(e) });
	}
}

async function revalidate(
	deps: RunDeps,
	warnings: string[],
	changes: number,
): Promise<void> {
	const secret = deps.env.REVALIDATE_SECRET;
	const site = deps.env.SITE_URL;
	if (!secret || !site || changes === 0) return;
	try {
		const res = await (deps.fetchImpl ?? fetch)(
			`${site.replace(/\/$/, "")}/api/revalidate`,
			{
				method: "POST",
				headers: { "x-revalidate-secret": secret },
				signal: AbortSignal.timeout(15_000),
			},
		);
		if (!res.ok) warnings.push(`revalidate: HTTP ${res.status}`);
	} catch (e) {
		warnings.push(`revalidate: ${describeError(e)}`);
	}
}

export function parseArgs(argv: string[]): RunOptions {
	const get = (name: string) =>
		argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
	const mode = get("mode") ?? "results";
	if (mode !== "results" && mode !== "full" && mode !== "backfill")
		throw new Error(`--mode invalido: ${mode} (results|full|backfill)`);
	const season = get("season");
	return {
		mode,
		seasonYear: season ? Number.parseInt(season, 10) : undefined,
		espnBootstrap: argv.includes("--espn-bootstrap"),
	};
}

async function main() {
	dotenv.config({ path: ".env.local", quiet: true });
	const opts = parseArgs(process.argv.slice(2));
	const pool = getPool();
	try {
		const outcome = await runSync(opts, {
			pool,
			http: new HttpClient(),
			adapters: { promiedos: promiedosAdapter, espn: espnAdapter },
			env: process.env,
			now: () => new Date(),
			log: (m) => console.log(m),
		});
		for (const w of outcome.warnings) console.log(`  warning: ${w}`);
		if (outcome.reconcile)
			console.log(
				`  reconcile: ${outcome.reconcile.compared} comparados, ${outcome.reconcile.mismatches} diferencias`,
			);
		process.exitCode = outcome.exitCode;
	} finally {
		await pool.end();
	}
}

if (process.argv[1]?.endsWith("run.ts")) {
	main().catch((e) => {
		console.error(describeError(e));
		process.exit(1);
	});
}
