import dotenv from "dotenv";
import type { Pool, PoolClient } from "pg";
import { getPool, withTransaction } from "./lib/db";
import { HttpClient } from "./lib/http";
import { getProfile } from "./profiles";
import type { CompetitionProfile } from "./profiles/types";
import { scoreboardYearMismatch } from "./sources/espn";
import {
	type EspnScoreboard,
	espnScoreboardSchema,
	espnStandingsSchema,
} from "./sources/espn.schema";

/**
 * Backfill de totales historicos (puntos y partidos por equipo y temporada) para la
 * tabla de promedios. Lee las TABLAS de ESPN (standings), las contrasta contra la suma
 * de los partidos del scoreboard y hace upsert idempotente en `relegation_season_totals`
 * (source = 'espn-standings'). No toca fixtures ni ninguna otra tabla.
 *
 * Uso: `npm run backfill:totals -- --season=2024|2025|all [--competition=ar/liga-profesional]`.
 * Exit: 0 ok, 1 fallo (incluye discrepancias), 2 alerta (equipos sin mapping).
 */

export const TOTALS_SOURCE = "espn-standings";
const BASE = "https://site.api.espn.com/apis";

export const EXIT_OK = 0;
export const EXIT_FAILED = 1;
export const EXIT_ALERT = 2;

export interface TeamTotal {
	espnId: string;
	name: string;
	played: number;
	points: number;
}

/** Discrepancia entre la tabla de ESPN y la suma de sus partidos (aborta sin escribir). */
export class TotalsMismatchError extends Error {
	constructor(readonly discrepancies: string[]) {
		super(
			`totales: la tabla de ESPN no coincide con la suma de partidos (${discrepancies.length}): ${discrepancies.slice(0, 5).join("; ")}`,
		);
		this.name = "TotalsMismatchError";
	}
}

function statValue(
	stats: Array<{ name: string; value?: number }>,
	name: string,
	team: string,
): number {
	const v = stats.find((s) => s.name === name)?.value;
	if (typeof v !== "number" || !Number.isInteger(v) || v < 0)
		throw new Error(`standings: ${team} sin "${name}" valido (${String(v)})`);
	return v;
}

/**
 * Suma las tablas de ESPN (una por `season type`) por equipo. Valida el anio de cada
 * tabla cuando ESPN lo informa y que un equipo no figure dos veces en la misma tabla.
 */
export function sumStandings(
	raws: readonly unknown[],
	seasonYear: number,
): Map<string, TeamTotal> {
	const totals = new Map<string, TeamTotal>();
	for (const raw of raws) {
		const parsed = espnStandingsSchema.safeParse(raw);
		if (!parsed.success)
			throw new Error("standings: el payload de ESPN no valida");
		const seen = new Set<string>();
		for (const child of parsed.data.children) {
			const year = child.standings.season;
			if (year !== undefined && year !== seasonYear)
				throw new Error(
					`standings: la tabla es de ${year}, no de la pedida (${seasonYear})`,
				);
			for (const e of child.standings.entries) {
				const id = e.team.id;
				if (seen.has(id))
					throw new Error(
						`standings: ${e.team.displayName} repetido en la tabla`,
					);
				seen.add(id);
				const played = statValue(e.stats, "gamesPlayed", e.team.displayName);
				const points = statValue(e.stats, "points", e.team.displayName);
				const t = totals.get(id) ?? {
					espnId: id,
					name: e.team.displayName,
					played: 0,
					points: 0,
				};
				t.played += played;
				t.points += points;
				totals.set(id, t);
			}
		}
	}
	return totals;
}

/**
 * Puntos y partidos por equipo sumando los partidos terminados del scoreboard cuyo slug
 * de season esta en `slugs`. El anio se valida con `events[].season.year` (el de
 * `leagues[0]` es el de la temporada vigente).
 */
export function sumScoreboard(
	data: EspnScoreboard,
	seasonYear: number,
	slugs: readonly string[],
	points = { win: 3, draw: 1 },
): Map<string, { played: number; points: number }> {
	const mismatch = scoreboardYearMismatch(data, seasonYear);
	if (mismatch) throw new Error(mismatch);
	const totals = new Map<string, { played: number; points: number }>();
	for (const ev of data.events) {
		if (!slugs.includes(ev.season.slug)) continue;
		const comp = ev.competitions[0];
		if (comp.status.type.state !== "post") continue;
		const [a, b] = comp.competitors;
		const sa = Number.parseInt(a.score, 10);
		const sb = Number.parseInt(b.score, 10);
		if (!Number.isInteger(sa) || !Number.isInteger(sb))
			throw new Error(`scoreboard: marcador invalido en el evento ${ev.id}`);
		for (const [c, mine, theirs] of [
			[a, sa, sb],
			[b, sb, sa],
		] as const) {
			const t = totals.get(c.team.id) ?? { played: 0, points: 0 };
			t.played += 1;
			t.points +=
				mine > theirs ? points.win : mine === theirs ? points.draw : 0;
			totals.set(c.team.id, t);
		}
	}
	return totals;
}

/** Diferencias entre la tabla y la suma de partidos (vacio = coinciden). */
export function compareTotals(
	standings: ReadonlyMap<string, TeamTotal>,
	scoreboard: ReadonlyMap<string, { played: number; points: number }>,
): string[] {
	const out: string[] = [];
	for (const t of standings.values()) {
		const s = scoreboard.get(t.espnId);
		if (!s)
			out.push(
				`${t.name} (${t.espnId}) esta en la tabla pero no en los partidos`,
			);
		else if (s.played !== t.played || s.points !== t.points)
			out.push(
				`${t.name} (${t.espnId}): tabla ${t.points} pts/${t.played} PJ, partidos ${s.points} pts/${s.played} PJ`,
			);
	}
	for (const id of scoreboard.keys())
		if (!standings.has(id))
			out.push(`equipo ${id} tiene partidos pero no esta en la tabla`);
	return out;
}

export interface ApplyResult {
	inserted: number;
	updated: number;
	unchanged: number;
	/** Equipos con un total cargado a mano (source distinto): no se tocan. */
	protectedTeams: string[];
	unmapped: Array<{ espnId: string; name: string }>;
}

/**
 * Upsert idempotente de los totales en `relegation_season_totals` (todo-o-nada, en la
 * transaccion del `client`). Solo equipos con mapping `espn`; un total de otra fuente
 * (ajuste manual) NUNCA se pisa. No toca fixtures.
 */
export async function applyTotals(
	client: PoolClient,
	args: {
		seasonId: string;
		totals: ReadonlyMap<string, TeamTotal>;
		sourceUrl: string;
	},
): Promise<ApplyResult> {
	const ids = [...args.totals.keys()];
	const { rows: maps } = await client.query<{
		external_id: string;
		internal_id: string;
	}>(
		`SELECT external_id, internal_id FROM source_mappings
		  WHERE source = 'espn' AND entity_type = 'team' AND external_id = ANY($1::text[])`,
		[ids],
	);
	const teamOf = new Map(maps.map((m) => [m.external_id, m.internal_id]));
	const { rows: existing } = await client.query<{
		team_id: string;
		source: string;
		points: number;
		played: number;
		source_url: string | null;
	}>(
		`SELECT team_id, source, points, played, source_url
		   FROM relegation_season_totals WHERE season_id = $1`,
		[args.seasonId],
	);
	const prev = new Map(existing.map((r) => [r.team_id, r]));
	const res: ApplyResult = {
		inserted: 0,
		updated: 0,
		unchanged: 0,
		protectedTeams: [],
		unmapped: [],
	};
	for (const t of args.totals.values()) {
		const teamId = teamOf.get(t.espnId);
		if (!teamId) {
			res.unmapped.push({ espnId: t.espnId, name: t.name });
			continue;
		}
		const old = prev.get(teamId);
		if (old && old.source !== TOTALS_SOURCE) {
			res.protectedTeams.push(t.name);
			continue;
		}
		if (
			old &&
			old.points === t.points &&
			old.played === t.played &&
			old.source_url === args.sourceUrl
		) {
			res.unchanged++;
			continue;
		}
		// El WHERE repite la guarda por si otra corrida cargo un ajuste manual entre medio.
		await client.query(
			`INSERT INTO relegation_season_totals (team_id, season_id, points, played, source, source_url)
			 VALUES ($1, $2, $3, $4, $5, $6)
			 ON CONFLICT (team_id, season_id) DO UPDATE
			   SET points = EXCLUDED.points, played = EXCLUDED.played, source_url = EXCLUDED.source_url
			 WHERE relegation_season_totals.source = $5`,
			[
				teamId,
				args.seasonId,
				t.points,
				t.played,
				TOTALS_SOURCE,
				args.sourceUrl,
			],
		);
		if (old) res.updated++;
		else res.inserted++;
	}
	return res;
}

export interface BackfillDeps {
	pool: Pool;
	http: Pick<HttpClient, "getJson">;
	log: (m: string) => void;
}

export interface BackfillResult extends ApplyResult {
	season: number;
	teams: number;
}

/**
 * Backfill de una temporada: baja las tablas y el scoreboard de ESPN, aborta si la tabla
 * no coincide con la suma de partidos y recien despues escribe.
 */
export async function backfillSeasonTotals(
	deps: BackfillDeps,
	profile: CompetitionProfile,
	seasonYear: number,
): Promise<BackfillResult> {
	const cfg = profile.relegationTotals?.[seasonYear];
	if (!cfg)
		throw new Error(
			`${profile.key}: sin configuracion de totales para ${seasonYear} (perfil.relegationTotals)`,
		);
	const league = profile.espn.leagueSlug;
	const urls = cfg.standingsTypes.map(
		(t) =>
			`${BASE}/v2/sports/soccer/${league}/standings?season=${seasonYear}&seasontype=${t}`,
	);
	const raws: unknown[] = [];
	for (const url of urls) raws.push(await deps.http.getJson("espn", url));
	const standings = sumStandings(raws, seasonYear);
	if (standings.size === 0)
		throw new Error(`standings ${seasonYear}: ESPN no devolvio equipos`);

	const sbRaw = await deps.http.getJson(
		"espn",
		`${BASE}/site/v2/sports/soccer/${league}/scoreboard?dates=${seasonYear}&limit=1000`,
	);
	const sb = espnScoreboardSchema.safeParse(sbRaw);
	if (!sb.success) throw new Error("scoreboard: el payload de ESPN no valida");
	const discrepancies = compareTotals(
		standings,
		sumScoreboard(sb.data, seasonYear, cfg.scoreboardSlugs),
	);
	if (discrepancies.length > 0) throw new TotalsMismatchError(discrepancies);

	const result = await withTransaction(deps.pool, async (client) => {
		const { rows } = await client.query<{ id: string }>(
			`SELECT s.id FROM seasons s JOIN leagues l ON l.id = s.league_id
			  WHERE l.scope = $1 AND l.slug = $2 AND s.year_start = $3`,
			[profile.scope, profile.leagueSlug, seasonYear],
		);
		if (rows.length !== 1)
			throw new Error(
				`${profile.key}: no existe la temporada ${seasonYear} en la base (aplicar la migracion/seed de temporadas primero)`,
			);
		return applyTotals(client, {
			seasonId: rows[0].id,
			totals: standings,
			sourceUrl: urls.join(" "),
		});
	});
	deps.log(
		`totales ${profile.key} ${seasonYear}: ${standings.size} equipos en ESPN, ${result.inserted} nuevos, ${result.updated} actualizados, ${result.unchanged} sin cambios, ${result.protectedTeams.length} protegidos (ajuste manual)`,
	);
	for (const n of result.protectedTeams)
		deps.log(`  protegido (source distinto de ${TOTALS_SOURCE}): ${n}`);
	for (const u of result.unmapped)
		deps.log(`  SIN MAPPING espn: ${u.name} (id ${u.espnId}), omitido`);
	return { season: seasonYear, teams: standings.size, ...result };
}

export interface BackfillArgs {
	seasons: number[];
	competition: string;
}

export function parseBackfillArgs(argv: string[]): BackfillArgs {
	const get = (name: string) =>
		argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
	const competition = get("competition") ?? "ar/liga-profesional";
	const profile = getProfile(competition);
	if (!profile) throw new Error(`--competition invalida: ${competition}`);
	const season = get("season");
	if (!season) throw new Error("--season requerido (anio o all)");
	const available = Object.keys(profile.relegationTotals ?? {}).map(Number);
	if (season === "all") return { seasons: available.sort(), competition };
	const year = Number(season);
	if (!available.includes(year))
		throw new Error(
			`--season invalido: ${season} (disponibles: ${available.join(", ")} o all)`,
		);
	return { seasons: [year], competition };
}

export async function runBackfillTotals(
	deps: BackfillDeps,
	args: BackfillArgs,
): Promise<number> {
	const profile = getProfile(args.competition);
	if (!profile) throw new Error(`--competition invalida: ${args.competition}`);
	let alert = false;
	for (const year of args.seasons) {
		const r = await backfillSeasonTotals(deps, profile, year);
		if (r.unmapped.length > 0) alert = true;
	}
	return alert ? EXIT_ALERT : EXIT_OK;
}

async function main() {
	dotenv.config({ path: ".env.local", quiet: true });
	const args = parseBackfillArgs(process.argv.slice(2));
	const pool = getPool();
	try {
		process.exitCode = await runBackfillTotals(
			{ pool, http: new HttpClient(), log: (m) => console.log(m) },
			args,
		);
	} finally {
		await pool.end();
	}
}

if (process.argv[1]?.endsWith("backfill-totals.ts")) {
	main().catch((e) => {
		// Sin la URL de la base ni el detalle del driver: solo el mensaje propio o el codigo.
		const code = (e as { code?: string }).code;
		console.error(
			e instanceof TotalsMismatchError || !code
				? (e as Error).message
				: `error de base de datos (${code})`,
		);
		process.exit(EXIT_FAILED);
	});
}
