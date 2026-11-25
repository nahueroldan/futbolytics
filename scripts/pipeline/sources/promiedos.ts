import { findUnknownKeys } from "./espn.schema";
import {
	PROMIEDOS_KNOWN_ROOT_KEYS,
	type PromiedosResponse,
	promiedosSchema,
} from "./promiedos.schema";
import {
	type NormalizedFixture,
	type NormalizedStanding,
	normalizedFixtureSchema,
	normalizedStandingSchema,
	type SnapshotContext,
	type SourceAdapter,
	SourceError,
	type SourceSnapshot,
} from "./types";

const URL_HC = "https://api.promiedos.com.ar/league/tables_and_fixtures/hc";

/** Offset de America/Argentina/Buenos_Aires (sin horario de verano desde 2009). */
export const ARGENTINA_OFFSET = "-03:00";

/**
 * H2: Promiedos entrega "DD-MM-YYYY HH:MM" en hora local argentina (el pipeline
 * viejo la guardaba como UTC). Se interpreta con offset -03:00. En modo full,
 * ESPN (verify-only) compara su kickoff UTC contra el guardado (`write.ts`) y
 * deja un warning `kickoff distinto` si no coincide.
 */
export function parsePromiedosKickoff(value: string): string {
	const m = /^(\d{1,2})-(\d{1,2})-(\d{4}) (\d{1,2}):(\d{2})$/.exec(value);
	if (!m) throw new Error(`start_time invalido: ${value}`);
	const [, d, mo, y, h, mi] = m;
	const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${mi}:00${ARGENTINA_OFFSET}`;
	const date = new Date(iso);
	if (Number.isNaN(date.getTime()))
		throw new Error(`start_time invalido: ${value}`);
	return date.toISOString();
}

function mapStatus(
	statusEnum: number,
	name: string,
): NormalizedFixture["status"] | null {
	if (statusEnum === 1) return "scheduled";
	if (statusEnum === 2) return "live";
	if (statusEnum === 3) return "finished";
	const n = name.toLowerCase();
	if (/suspend|posterg|aplaz/.test(n)) return "postponed";
	if (/cancel/.test(n)) return "cancelled";
	return null;
}

const STAGE_ROUND: Array<[RegExp, number]> = [
	[/octavos/i, 1],
	[/cuartos/i, 2],
	[/semi/i, 3],
	[/^final$/i, 4],
];

export function normalizePromiedos(
	data: PromiedosResponse,
	ctx: Pick<SnapshotContext, "tournament">,
	warnings: string[],
): { fixtures: NormalizedFixture[]; standings: NormalizedStanding[] } {
	// El torneo (apertura/clausura) se toma del nombre de la liga si lo trae;
	// si no, del contexto (torneo en curso segun la DB).
	const named = /(apertura|clausura)/i
		.exec(data.league.name)?.[1]
		?.toLowerCase();
	const tournament = (named ?? ctx.tournament) as
		| "apertura"
		| "clausura"
		| undefined;
	if (!tournament)
		warnings.push(
			"promiedos: no se pudo determinar el torneo (apertura/clausura)",
		);

	const fixtures: NormalizedFixture[] = [];
	for (const filter of data.games.filters) {
		for (const game of filter.games ?? []) {
			const label = game.stage_round_name ?? filter.name;
			const stage = STAGE_ROUND.find(([re]) => re.test(label))?.[1] ?? null;
			const digits = /\d+/.exec(label)?.[0];
			if (stage === null && !digits) {
				warnings.push(
					`promiedos: partido ${game.id} sin numero de fecha ("${label}"), omitido`,
				);
				continue;
			}
			const status = mapStatus(game.status.enum, game.status.name);
			if (!status) {
				warnings.push(
					`promiedos: estado desconocido ${game.status.enum}/${game.status.name} (partido ${game.id}), omitido`,
				);
				continue;
			}
			const hasScore = status === "finished" || status === "live";
			const [home, away] = game.teams;
			fixtures.push(
				normalizedFixtureSchema.parse({
					externalId: game.id,
					homeTeamExtId: home.id,
					awayTeamExtId: away.id,
					kickoffUtc: parsePromiedosKickoff(game.start_time),
					round: stage ?? Number.parseInt(digits as string, 10),
					phaseHint: tournament
						? stage
							? `${tournament}-playoffs`
							: tournament
						: null,
					status,
					homeScore: hasScore ? (game.scores?.[0] ?? null) : null,
					awayScore: hasScore ? (game.scores?.[1] ?? null) : null,
				}),
			);
		}
	}

	const standings: NormalizedStanding[] = [];
	for (const group of data.tables_groups) {
		const letter = /([AB])\s*$/i.exec(group.name ?? "")?.[1]?.toUpperCase();
		if (!letter) continue;
		for (const row of group.table.rows) {
			const val = (key: string) => row.values.find((v) => v.key === key)?.value;
			const int = (key: string) => {
				const v = val(key);
				return v !== undefined && /^-?\d+$/.test(v)
					? Number.parseInt(v, 10)
					: null;
			};
			const goals = /^(\d+):(\d+)$/.exec(val("Goals") ?? "");
			standings.push(
				normalizedStandingSchema.parse({
					phaseHint: tournament ?? null,
					group: letter,
					teamExtId: row.entity.object.id,
					position: row.num ?? null,
					played: int("GamePlayed") ?? 0,
					points: int("Points") ?? 0,
					won: int("GamesWon"),
					drawn: int("GamesEven"),
					lost: int("GamesLost"),
					goalsFor: goals ? Number.parseInt(goals[1], 10) : null,
					goalsAgainst: goals ? Number.parseInt(goals[2], 10) : null,
				}),
			);
		}
	}
	return { fixtures, standings };
}

export const promiedosAdapter: SourceAdapter = {
	name: "promiedos",
	capabilities: {
		fixtures: true,
		standings: true,
		groups: true,
		relegation: false,
		kickoffIsUtc: false,
	},
	async fetchSnapshot(ctx: SnapshotContext): Promise<SourceSnapshot> {
		const warnings: string[] = [];
		const payload = await ctx.http.getJson("promiedos", URL_HC);
		const parsed = promiedosSchema.safeParse(payload);
		if (!parsed.success) {
			const issues = parsed.error.issues
				.slice(0, 5)
				.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`);
			throw new SourceError(
				"schema_error",
				"promiedos: el payload no valida",
				"promiedos",
				payload,
				issues,
			);
		}
		const unknown = findUnknownKeys(
			parsed.data,
			PROMIEDOS_KNOWN_ROOT_KEYS,
			"root",
		);
		if (unknown.length)
			warnings.push(
				`promiedos: claves nuevas en el payload: ${unknown.join(", ")}`,
			);
		let normalized: ReturnType<typeof normalizePromiedos>;
		try {
			normalized = normalizePromiedos(parsed.data, ctx, warnings);
		} catch (e) {
			throw new SourceError(
				"schema_error",
				`promiedos: normalizacion fallida: ${(e as Error).message}`,
				"promiedos",
				payload,
				[(e as Error).message.slice(0, 300)],
			);
		}
		return {
			source: "promiedos",
			fetchedAt: ctx.now.toISOString(),
			fixtures: normalized.fixtures,
			standings: ctx.withStandings ? normalized.standings : [],
			relegation: [],
			warnings,
			raw: [payload],
		};
	},
};
