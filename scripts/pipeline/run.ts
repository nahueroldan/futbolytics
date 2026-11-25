import dotenv from "dotenv";
import type { Pool } from "pg";
import { checkSnapshotInvariants } from "./invariants";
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
import { applySnapshot, type WritePolicy, type WriteResult } from "./write";

export interface RunOptions {
	mode: SyncMode;
	seasonYear?: number;
	/**
	 * Solo backfill: si Promiedos no responde, permite que ESPN CREE partidos.
	 * Es una excepcion explicita a la politica (ESPN solo actualiza), pensada
	 * para la carga inicial cuando Promiedos no esta disponible.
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

async function detectTournament(
	pool: Pool,
	seasonYear: number,
	now: Date,
): Promise<"apertura" | "clausura"> {
	const { rows } = await pool.query(
		`SELECT p.slug FROM fixtures f JOIN season_phases p ON p.id = f.phase_id
		   JOIN seasons s ON s.id = f.season_id
		  WHERE s.year_start = $1
		  ORDER BY abs(extract(epoch FROM (f.match_date - $2::timestamptz))) LIMIT 1`,
		[seasonYear, now.toISOString()],
	);
	return rows[0]?.slug?.startsWith("clausura") ? "clausura" : "apertura";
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
			withTransaction(pool, (client) =>
				applySnapshot(client, snap, { policy, seasonYear }),
			);

		const snapshots: SourceSnapshot[] = [];
		let schemaFailure = false;
		let primaryError: unknown;

		// 1. Fuente primaria: Promiedos.
		let primary: SourceSnapshot | null = null;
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
							`score_conflict: ${v.conflicts} partido(s) con score distinto entre fuentes`,
						);
				} catch (e) {
					noteFailure("espn", e);
				}
			}
		} else {
			// 3. Respaldo: ESPN. Solo actualiza partidos existentes (salvo bootstrap explicito).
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
				const status: SyncStatus = schemaFailure ? "schema_error" : "failed";
				return await finish(status, 1, {
					errorMessage: `ninguna fuente disponible (promiedos: ${describeError(primaryError)}; espn: ${describeError(e)})`,
				});
			}
			const policy: WritePolicy =
				opts.mode === "backfill" && opts.espnBootstrap
					? "primary"
					: "update-only";
			warnings.push(
				`promiedos no disponible: se usa espn con politica ${policy}`,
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
			if (res.skippedNew > 0)
				warnings.push(
					`espn (solo actualiza): ${res.skippedNew} partido(s) nuevos no creados`,
				);
		}

		// 4. Reconciliacion (full/backfill).
		let reconcile: RunOutcome["reconcile"];
		let exitCode = 0;
		let status: SyncStatus = "success";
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
