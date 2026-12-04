import dotenv from "dotenv";
import type { Pool } from "pg";
import { checkSnapshotInvariants, mappableRatio } from "./invariants";
import { getPool, withTransaction } from "./lib/db";
import { HttpClient } from "./lib/http";
import {
	AR_LIGA_PROFESIONAL,
	type CompetitionProfile,
	enabledProfiles,
	getProfile,
} from "./profiles";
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
import { type LineupSyncResult, syncLineups } from "./sync-lineups";
import {
	finishSync,
	hashPayloads,
	type SyncMode,
	type SyncStatus,
	saveArtifact,
	startSync,
} from "./sync-log";
import { type RosterSyncResult, syncRoster } from "./sync-roster";
import {
	applyMatchEvents,
	applySnapshot,
	type WritePolicy,
	type WriteResult,
} from "./write";

/** Codigos de salida: 0 ok, 1 fallo, 2 alerta (diferencias), 3 paridad/configuracion. */
export const EXIT_OK = 0;
export const EXIT_FAILED = 1;
export const EXIT_ALERT = 2;
export const EXIT_CONFIG = 3;

export interface RunOptions {
	mode: SyncMode;
	/**
	 * Competencia a sincronizar. Sin ella se usa la Liga Profesional (compatibilidad
	 * de los tests); `main` siempre la pasa explicita.
	 */
	profile?: CompetitionProfile;
	seasonYear?: number;
	/**
	 * Solo backfill: si Promiedos no entrega, permite que ESPN CREE partidos aunque
	 * Promiedos siga activo y la falla todavia no sea persistente. Excepcion
	 * explicita a la politica de respaldo (update-only), pensada para la carga
	 * inicial. Con Promiedos desactivado o caido de forma persistente, ESPN ya es
	 * primaria completa y no hace falta.
	 */
	espnBootstrap?: boolean;
	/**
	 * Incluye el sync de plantel (ESPN) al final de la corrida, en la misma fila de
	 * `sync_log`. Solo tiene efecto en `full`; el CLI lo activa en `--mode=full`.
	 * Con `mode: "roster"` (`--roster-only`) corre solo el plantel.
	 */
	roster?: boolean;
	/**
	 * Incluye el sync de alineaciones (ESPN) en `full` (hasta `lineups.maxPerRun` del
	 * perfil) y en `results` (hasta `lineups.resultsMaxPerRun`, p. ej. 10); el CLI lo
	 * activa en ambos. Con `mode: "lineups"` (`--lineups-only`) corre solo eso.
	 */
	lineups?: boolean;
	/** Pisa el tope de partidos por corrida del perfil (`--lineups-limit=N`). */
	lineupsLimit?: number;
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
	/** `config_error`: la paridad con la base fallo y no se toco nada (sin fila en `sync_log`). */
	status: SyncStatus | "config_error";
	exitCode: number;
	/** `null` si la corrida no llego a abrir su fila de `sync_log` (paridad fallida). */
	syncId: string | null;
	/** Clave de la competencia sincronizada. */
	competition?: string;
	sourceUsed: string | null;
	inserted: number;
	updated: number;
	warnings: string[];
	reconcile?: { compared: number; mismatches: number };
}

export type ParityResult =
	| { ok: true; leagueId: string; seasonYear: number }
	| { ok: false; error: string };

/**
 * Paridad con la base, antes de tocar nada: el perfil exige una fila
 * `leagues(scope, slug)` y la temporada (la pedida, o la actual si no se pide).
 */
export async function checkParity(
	pool: Pool,
	profile: CompetitionProfile,
	requestedYear?: number,
): Promise<ParityResult> {
	const league = await pool.query(
		`SELECT id FROM leagues WHERE scope = $1 AND slug = $2`,
		[profile.scope, profile.leagueSlug],
	);
	if (league.rows.length === 0)
		return {
			ok: false,
			error: `${profile.key}: no existe leagues(scope='${profile.scope}', slug='${profile.leagueSlug}') (correr db:seed)`,
		};
	const leagueId = league.rows[0].id as string;
	if (requestedYear) {
		const { rows } = await pool.query(
			`SELECT 1 FROM seasons WHERE league_id = $1 AND year_start = $2`,
			[leagueId, requestedYear],
		);
		if (rows.length === 0)
			return {
				ok: false,
				error: `${profile.key}: no existe la temporada ${requestedYear} (correr db:seed)`,
			};
		return { ok: true, leagueId, seasonYear: requestedYear };
	}
	const { rows } = await pool.query(
		`SELECT year_start FROM seasons WHERE league_id = $1 AND is_current
		  ORDER BY year_start DESC LIMIT 1`,
		[leagueId],
	);
	if (rows.length === 0)
		return {
			ok: false,
			error: `${profile.key}: no hay temporada actual (correr db:seed)`,
		};
	return { ok: true, leagueId, seasonYear: rows[0].year_start as number };
}

/** results: hay algo que consultar si hay partidos entre now-4h y now, o pasados sin resultado. */
export async function hasPendingMatches(
	pool: Pool,
	leagueId: string,
	seasonYear: number,
	now: Date,
): Promise<boolean> {
	const { rows } = await pool.query(
		`SELECT EXISTS (
		   SELECT 1 FROM fixtures f JOIN seasons s ON s.id = f.season_id
		    WHERE s.league_id = $1 AND s.year_start = $2
		      AND f.match_date <= $3
		      AND (f.match_date >= $3::timestamptz - interval '4 hours' OR f.status IN ('scheduled', 'live'))
		 ) AS pending`,
		[leagueId, seasonYear, now.toISOString()],
	);
	return rows[0].pending as boolean;
}

/** Torneo (apertura/clausura) de la fase con el partido mas cercano a `now`, solo de la liga dada (`leagues.id`). */
export async function detectTournament(
	pool: Pool,
	seasonYear: number,
	now: Date,
	leagueId: string,
): Promise<"apertura" | "clausura"> {
	const { rows } = await pool.query(
		`SELECT p.slug FROM fixtures f JOIN season_phases p ON p.id = f.phase_id
		   JOIN seasons s ON s.id = f.season_id
		  WHERE s.year_start = $1 AND s.league_id = $3
		  ORDER BY abs(extract(epoch FROM (f.match_date - $2::timestamptz))) LIMIT 1`,
		[seasonYear, now.toISOString(), leagueId],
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
 * (excluye skipped/running) de la MISMA liga terminaron usando ESPN, es decir
 * Promiedos no entrego.
 */
export async function isPromiedosPersistentlyDown(
	pool: Pool,
	currentSyncId: string,
	leagueId: string,
	runs = PERSISTENT_FAILURE_RUNS,
): Promise<boolean> {
	const { rows } = await pool.query(
		`SELECT source_used FROM sync_log
		  WHERE id <> $1 AND league_id = $3 AND status NOT IN ('skipped', 'running')
		  ORDER BY started_at DESC LIMIT $2`,
		[currentSyncId, runs, leagueId],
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
	const profile = opts.profile ?? AR_LIGA_PROFESIONAL;
	// Paridad con la base: si falla no se abre `sync_log` ni se toca nada.
	const parity = await checkParity(pool, profile, opts.seasonYear);
	if (!parity.ok) {
		log(`paridad: ${parity.error}`);
		return {
			status: "config_error",
			exitCode: EXIT_CONFIG,
			syncId: null,
			competition: profile.key,
			sourceUsed: null,
			inserted: 0,
			updated: 0,
			warnings: [parity.error],
		};
	}
	const { leagueId, seasonYear } = parity;
	const syncId = await startSync(pool, opts.mode, {
		id: leagueId,
		syncSource: profile.syncSource,
	});
	const warnings: string[] = [];
	let sourceUsed: string | null = null;
	let hash: string | null = null;
	const totals = { inserted: 0, updated: 0 };

	/** Plantel (ESPN): suma sus jugadores nuevos/actualizados a la misma fila de `sync_log`. */
	const rosterStep = async (): Promise<RosterSyncResult> => {
		const r = await syncRoster(
			profile,
			{ leagueId, seasonYear },
			{
				pool,
				http: deps.http,
				now: deps.now,
				log,
				artifactsDir: deps.artifactsDir,
			},
		);
		totals.inserted += r.inserted;
		totals.updated += r.updated;
		warnings.push(...r.warnings);
		return r;
	};

	/** Alineaciones (ESPN): suma alineaciones y jugadores nuevos a la misma fila de `sync_log`. */
	const lineupsStep = async (): Promise<LineupSyncResult | null> => {
		if (!profile.lineups) {
			warnings.push(`alineaciones: ${profile.key} no lo declara en su perfil`);
			return null;
		}
		const limit =
			opts.lineupsLimit ??
			(opts.mode === "results"
				? (profile.lineups.resultsMaxPerRun ?? 10)
				: profile.lineups.maxPerRun);
		const r = await syncLineups(
			profile,
			{ leagueId, seasonYear },
			{
				pool,
				http: deps.http,
				now: deps.now,
				log,
				artifactsDir: deps.artifactsDir,
			},
			{ limit },
		);
		totals.inserted += r.teamsCreated + r.playersCreated.length;
		totals.updated += r.teamsUpdated;
		warnings.push(...r.warnings);
		return r;
	};
	/** Alerta (partial / exit 2): corte de la etapa; los invalidos solo en full y lineups. */
	const lineupsAlert = (r: LineupSyncResult | null): boolean =>
		r !== null &&
		(r.aborted || (opts.mode !== "results" && r.matchesInvalid > 0));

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
			`sync ${profile.key} ${syncId}: ${status} (${sourceUsed ?? "sin fuente"}) +${totals.inserted} ~${totals.updated}`,
		);
		return {
			status,
			exitCode,
			syncId,
			competition: profile.key,
			sourceUsed,
			...totals,
			warnings,
			reconcile: extra.reconcile,
		};
	};

	try {
		const now = deps.now();

		if (opts.mode === "roster") {
			const r = await rosterStep();
			sourceUsed = "espn";
			return await finish(
				r.aborted || r.teamsOmitted > 0 ? "partial" : "success",
				r.aborted || r.teamsOmitted > 0 ? EXIT_ALERT : EXIT_OK,
			);
		}

		if (opts.mode === "lineups") {
			const r = await lineupsStep();
			sourceUsed = "espn";
			const alert = lineupsAlert(r);
			if (totals.inserted + totals.updated > 0)
				await revalidate(deps, warnings, totals.inserted + totals.updated);
			return await finish(
				alert ? "partial" : "success",
				alert ? EXIT_ALERT : EXIT_OK,
			);
		}

		if (
			opts.mode === "results" &&
			!(await hasPendingMatches(pool, leagueId, seasonYear, now))
		) {
			warnings.push(
				"sin partidos en la ventana ni pasados sin resultado: no se hicieron requests",
			);
			// Los partidos que ya terminaron pueden no tener alineacion todavia.
			if (opts.lineups) {
				const r = await lineupsStep();
				if (r) sourceUsed = "espn";
				const changes = totals.inserted + totals.updated;
				if (changes > 0) await revalidate(deps, warnings, changes);
				if (lineupsAlert(r)) return await finish("partial", EXIT_ALERT);
				if (changes > 0) return await finish("success", EXIT_OK);
			}
			return await finish("skipped", 0);
		}

		const ctx: SnapshotContext = {
			http: deps.http,
			seasonYear,
			withStandings: opts.mode !== "results",
			tournament: await detectTournament(pool, seasonYear, now, leagueId),
			profile,
			now,
		};

		const fetchValidated = async (
			name: SourceName,
		): Promise<SourceSnapshot> => {
			if (!profile.sources.includes(name))
				throw new Error(`fuente no habilitada para ${profile.key}`);
			const snap = await deps.adapters[name].fetchSnapshot(ctx);
			const inv = checkSnapshotInvariants(snap, profile);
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
				const res = await applySnapshot(client, snap, {
					policy,
					seasonYear,
					leagueId,
				});
				// Goles y tarjetas (solo ESPN los informa) en la misma transaccion.
				const ev = await applyMatchEvents(client, snap, {
					seasonYear,
					leagueId,
				});
				if (ev.fixtures > 0)
					res.warnings.push(
						`detalle: ${ev.events} evento(s) en ${ev.fixtures} partido(s)${ev.skipped ? `, ${ev.skipped} omitidos por equipo sin mapping` : ""}`,
					);
				return res;
			});

		const snapshots: SourceSnapshot[] = [];
		let schemaFailure = false;
		let primaryError: unknown;
		let exitCode = EXIT_OK;
		let status: SyncStatus = "success";

		// 1. Fuente primaria: Promiedos (salvo que este desactivada o el perfil no la use).
		const promiedosOff =
			isPromiedosDisabled(deps.env) || !profile.sources.includes("promiedos");
		let primary: SourceSnapshot | null = null;
		if (promiedosOff) {
			const byEnv = isPromiedosDisabled(deps.env);
			primaryError = new Error(
				byEnv
					? "desactivada (SOURCE_PROMIEDOS_ENABLED=false)"
					: `no habilitada para ${profile.key}`,
			);
			warnings.push(
				byEnv
					? "promiedos: desactivado por SOURCE_PROMIEDOS_ENABLED"
					: `promiedos: no habilitado para ${profile.key}`,
			);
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
				return await finish(failStatus, EXIT_FAILED, {
					errorMessage: `ninguna fuente disponible (promiedos: ${describeError(primaryError)}; espn: ${describeError(e)})`,
				});
			}
			const persistent =
				!promiedosOff &&
				(await isPromiedosPersistentlyDown(pool, syncId, leagueId));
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
					exitCode = EXIT_ALERT;
				}
			}
		}

		// 3b. Plantel (solo full con `roster`): un equipo invalido no frena la corrida,
		// pero deja la corrida en alerta (partial / exit 2).
		if (opts.mode === "full" && opts.roster) {
			const r = await rosterStep();
			if (r.aborted || r.teamsOmitted > 0) {
				status = "partial";
				exitCode = EXIT_ALERT;
			}
		}

		// 3c. Alineaciones (full y results con `lineups`): un partido invalido no frena
		// la corrida; en full deja alerta (partial / exit 2), en results solo advertencia.
		if ((opts.mode === "full" || opts.mode === "results") && opts.lineups) {
			const r = await lineupsStep();
			if (lineupsAlert(r)) {
				status = "partial";
				exitCode = EXIT_ALERT;
			}
		}

		// 4. Reconciliacion (full/backfill).
		let reconcile: RunOutcome["reconcile"];
		if (opts.mode !== "results") {
			const rec = await withTransaction(pool, (client) =>
				reconcileStandings(client, seasonYear, snapshots, leagueId),
			);
			reconcile = { compared: rec.compared, mismatches: rec.mismatches.length };
			if (rec.compared === 0)
				warnings.push(
					"reconcile: ninguna fuente entrego standings para comparar",
				);
			if (rec.mismatches.length > 0) {
				status = "partial";
				exitCode = EXIT_ALERT;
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
		return await finish("failed", EXIT_FAILED, {
			errorMessage: describeError(e),
		});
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

export interface CliOptions extends Omit<RunOptions, "profile"> {
	/** Clave de catalogo (`--competition=ar/liga-profesional`); sin ella, los perfiles habilitados. */
	competition?: string;
}

export function parseArgs(argv: string[]): CliOptions {
	const get = (name: string) =>
		argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
	const rosterOnly = argv.includes("--roster-only");
	const lineupsOnly = argv.includes("--lineups-only");
	const lineupsLimitArg = get("lineups-limit");
	const lineupsLimit =
		lineupsLimitArg === undefined ? undefined : Number(lineupsLimitArg);
	if (
		lineupsLimit !== undefined &&
		!(Number.isInteger(lineupsLimit) && lineupsLimit >= 0)
	)
		throw new Error(
			`--lineups-limit invalido: ${lineupsLimitArg} (entero >= 0)`,
		);
	if (rosterOnly && lineupsOnly)
		throw new Error("--roster-only y --lineups-only son excluyentes");
	const requested = get("mode") ?? "results";
	if (
		requested !== "results" &&
		requested !== "full" &&
		requested !== "backfill"
	)
		throw new Error(`--mode invalido: ${requested} (results|full|backfill)`);
	// `--roster-only` corre solo el plantel (modo interno "roster"); `full` lo incluye.
	// `--lineups-only` corre solo las alineaciones (modo interno "lineups").
	const mode: SyncMode = rosterOnly
		? "roster"
		: lineupsOnly
			? "lineups"
			: requested;
	const season = get("season");
	const competition = get("competition");
	if (competition !== undefined && !getProfile(competition))
		throw new Error(`--competition invalida: ${competition}`);
	return {
		mode,
		seasonYear: season ? Number.parseInt(season, 10) : undefined,
		espnBootstrap: argv.includes("--espn-bootstrap"),
		roster: mode === "full",
		lineups: mode === "full" || mode === "results" || mode === "lineups",
		lineupsLimit,
		competition,
	};
}

/** Perfiles a recorrer: el pedido (aunque este deshabilitado) o todos los habilitados. */
export function selectProfiles(competition?: string): CompetitionProfile[] {
	if (competition === undefined) return enabledProfiles();
	const p = getProfile(competition);
	if (!p) throw new Error(`--competition invalida: ${competition}`);
	return [p];
}

/**
 * Recorre los perfiles EN SECUENCIA en el mismo proceso. Cada liga tiene su
 * propia fila de `sync_log`; una que falla (o lanza) no frena a las otras. El
 * codigo de salida global es el maximo de los de cada liga.
 */
export async function runProfiles(
	opts: Omit<RunOptions, "profile">,
	deps: RunDeps,
	profiles: CompetitionProfile[],
): Promise<{ outcomes: RunOutcome[]; exitCode: number }> {
	const outcomes: RunOutcome[] = [];
	for (const profile of profiles) {
		try {
			outcomes.push(await runSync({ ...opts, profile }, deps));
		} catch (e) {
			deps.log(`${profile.key}: error inesperado: ${describeError(e)}`);
			outcomes.push({
				status: "failed",
				exitCode: EXIT_FAILED,
				syncId: null,
				competition: profile.key,
				sourceUsed: null,
				inserted: 0,
				updated: 0,
				warnings: [describeError(e)],
			});
		}
	}
	return {
		outcomes,
		exitCode: Math.max(EXIT_OK, ...outcomes.map((o) => o.exitCode)),
	};
}

async function main() {
	dotenv.config({ path: ".env.local", quiet: true });
	const { competition, ...opts } = parseArgs(process.argv.slice(2));
	const profiles = selectProfiles(competition);
	if (profiles.length === 0) throw new Error("no hay perfiles habilitados");
	const pool = getPool();
	try {
		const { outcomes, exitCode } = await runProfiles(
			opts,
			{
				pool,
				http: new HttpClient(),
				adapters: { promiedos: promiedosAdapter, espn: espnAdapter },
				env: process.env,
				now: () => new Date(),
				log: (m) => console.log(m),
			},
			profiles,
		);
		for (const outcome of outcomes) {
			for (const w of outcome.warnings)
				console.log(`  [${outcome.competition}] warning: ${w}`);
			if (outcome.reconcile)
				console.log(
					`  [${outcome.competition}] reconcile: ${outcome.reconcile.compared} comparados, ${outcome.reconcile.mismatches} diferencias`,
				);
		}
		process.exitCode = exitCode;
	} finally {
		await pool.end();
	}
}

if (process.argv[1]?.endsWith("run.ts")) {
	main().catch((e) => {
		console.error(describeError(e));
		process.exit(EXIT_FAILED);
	});
}
