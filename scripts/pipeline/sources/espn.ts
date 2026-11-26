import {
	type EspnDetail,
	type EspnScoreboard,
	type EspnStandings,
	espnDetailSchema,
	espnScoreboardSchema,
	espnStandingsSchema,
	findUnknownKeys,
	KNOWN_KEYS,
} from "./espn.schema";
import {
	type MatchEventType,
	type NormalizedFixture,
	type NormalizedMatchEvent,
	type NormalizedStanding,
	normalizedFixtureSchema,
	normalizedMatchEventSchema,
	normalizedStandingSchema,
	type SnapshotContext,
	type SourceAdapter,
	SourceError,
	type SourceSnapshot,
} from "./types";

const BASE = "https://site.api.espn.com/apis";

/** Ids de "season type" de ESPN con tabla de posiciones (fases regulares). */
const STANDINGS_TYPES: Array<{ seasonType: number; phase: string }> = [
	{ seasonType: 1, phase: "apertura" },
	{ seasonType: 6, phase: "clausura" },
];

const STAGE_ROUND: Record<string, number> = {
	"round-of-16": 1,
	quarterfinals: 2,
	semifinals: 3,
	final: 4,
};

/** Slug de season de ESPN -> fase interna y ronda (solo playoffs). */
export function phaseFromEspnSlug(
	slug: string,
): { phase: string; stage: number | null } | null {
	if (slug === "torneo-apertura") return { phase: "apertura", stage: null };
	if (slug === "torneo-clausura") return { phase: "clausura", stage: null };
	const m =
		/^(apertura|clausura)---(round-of-16|quarterfinals|semifinals|final)$/.exec(
			slug,
		);
	if (m) return { phase: `${m[1]}-playoffs`, stage: STAGE_ROUND[m[2]] };
	return null;
}

function mapStatus(
	name: string,
	state: "pre" | "in" | "post",
	completed: boolean,
): NormalizedFixture["status"] {
	const n = name.toUpperCase();
	if (n.includes("POSTPONED")) return "postponed";
	if (n.includes("CANCEL") || n.includes("ABANDON")) return "cancelled";
	if (state === "in") return "live";
	if (state === "post" && completed) return "finished";
	return "scheduled";
}

function parseScore(raw: string): number | null {
	return /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : null;
}

/** Tipo interno de una jugada clave, o null si no es gol ni tarjeta del partido. */
function eventType(d: EspnDetail): MatchEventType | null {
	// La tanda de penales (shootout) no es parte del marcador ni del minutaje.
	if (d.shootout) return null;
	if (d.scoringPlay) {
		if (d.ownGoal) return "own_goal";
		return d.penaltyKick ? "penalty_goal" : "goal";
	}
	if (d.redCard) return "red_card";
	if (d.yellowCard) return "yellow_card";
	return null;
}

/** "45'" -> 45; "90'+2'" -> 90 + 2 de adicional; null si no se entiende. */
export function parseClock(
	display: string | undefined,
	value: number | undefined,
): { minute: number; minuteExtra: number | null } | null {
	const m = /^(\d+)'?(?:\s*\+\s*(\d+)'?)?$/.exec((display ?? "").trim());
	if (m)
		return {
			minute: Number.parseInt(m[1], 10),
			minuteExtra: m[2] ? Number.parseInt(m[2], 10) : null,
		};
	if (typeof value === "number" && value >= 0)
		return { minute: Math.floor(value / 60), minuteExtra: null };
	return null;
}

/**
 * Goles y tarjetas de un partido a partir de `details[]`. Devuelve `null` si el
 * payload no trae `details` (no se debe tocar lo guardado). Orden cronologico;
 * las jugadas que no se entienden se omiten con warning.
 */
export function normalizeMatchEvents(
	eventId: string,
	details: unknown[] | undefined,
	warnings: string[],
): NormalizedMatchEvent[] | null {
	if (!details) return null;
	const parsed: Array<{
		type: MatchEventType;
		teamExtId: string;
		minute: number;
		minuteExtra: number | null;
		playerName: string | null;
		jersey: number | null;
		order: number;
	}> = [];
	details.forEach((raw, order) => {
		const d = espnDetailSchema.safeParse(raw);
		if (!d.success) {
			warnings.push(
				`espn: jugada ${order} del evento ${eventId} no valida, omitida`,
			);
			return;
		}
		const type = eventType(d.data);
		if (!type) return;
		const clock = parseClock(d.data.clock?.displayValue, d.data.clock?.value);
		if (!clock) {
			warnings.push(
				`espn: jugada ${order} del evento ${eventId} sin minuto, omitida`,
			);
			return;
		}
		const athlete = d.data.athletesInvolved?.[0];
		const jersey = /^\d{1,3}$/.test(athlete?.jersey ?? "")
			? Number.parseInt(athlete?.jersey as string, 10)
			: null;
		parsed.push({
			type,
			teamExtId: d.data.team.id,
			...clock,
			playerName: athlete?.displayName?.trim() || null,
			jersey,
			order,
		});
	});
	parsed.sort(
		(a, b) =>
			a.minute - b.minute ||
			(a.minuteExtra ?? 0) - (b.minuteExtra ?? 0) ||
			a.order - b.order,
	);
	return parsed.map(({ order: _order, ...e }, seq) =>
		normalizedMatchEventSchema.parse({
			...e,
			seq,
			externalId: `${eventId}:${seq}`,
		}),
	);
}

export function normalizeScoreboard(
	data: EspnScoreboard,
	warnings: string[],
): NormalizedFixture[] {
	const unknown = new Set<string>();
	const base: Array<NormalizedFixture & { _stage: number | null }> = [];
	for (const ev of data.events) {
		for (const k of findUnknownKeys(ev, KNOWN_KEYS.event, "events[]"))
			unknown.add(k);
		const comp = ev.competitions[0];
		for (const k of findUnknownKeys(
			comp,
			KNOWN_KEYS.competition,
			"events[].competitions[]",
		))
			unknown.add(k);
		const home = comp.competitors.find((c) => c.homeAway === "home");
		const away = comp.competitors.find((c) => c.homeAway === "away");
		if (!home || !away) {
			warnings.push(`espn: evento ${ev.id} sin local/visitante, omitido`);
			continue;
		}
		for (const c of comp.competitors)
			for (const k of findUnknownKeys(
				c,
				KNOWN_KEYS.competitor,
				"competitors[]",
			))
				unknown.add(k);
		const kickoff = new Date(ev.date);
		if (Number.isNaN(kickoff.getTime())) {
			warnings.push(
				`espn: evento ${ev.id} con fecha invalida (${ev.date}), omitido`,
			);
			continue;
		}
		const t = comp.status.type;
		const status = mapStatus(t.name, t.state, t.completed);
		const hasScore = status === "finished" || status === "live";
		const phase = phaseFromEspnSlug(ev.season.slug);
		if (!phase)
			warnings.push(
				`espn: season slug desconocido "${ev.season.slug}" (evento ${ev.id})`,
			);
		base.push({
			externalId: ev.id,
			homeTeamExtId: home.team.id,
			awayTeamExtId: away.team.id,
			kickoffUtc: kickoff.toISOString(),
			round: phase?.stage ?? 1,
			phaseHint: phase?.phase ?? null,
			status,
			homeScore: hasScore ? parseScore(home.score) : null,
			awayScore: hasScore ? parseScore(away.score) : null,
			events:
				status === "finished" || status === "live"
					? normalizeMatchEvents(ev.id, comp.details, warnings)
					: null,
			_stage: phase?.stage ?? null,
		});
	}
	if (unknown.size > 0)
		warnings.push(
			`espn: claves nuevas en el payload: ${[...unknown].sort().join(", ")}`,
		);

	deriveRegularRounds(base);
	return base.map(({ _stage, ...f }) => normalizedFixtureSchema.parse(f));
}

/** Fechas de la fase de zonas (cada equipo juega 16 partidos). */
export const ZONE_ROUNDS = 16;

/**
 * ESPN no informa la fecha (matchday): el payload no trae `week`, `round` ni
 * notas con la jornada (verificado sobre el scoreboard real). Para las fases de
 * zonas se deriva asi: en orden cronologico estable (kickoff, luego id), cada
 * partido va a la primera fecha r (1, 2, ...) donde NINGUN equipo juega ya.
 * Asi cada equipo tiene sus partidos en fechas distintas y las reprogramaciones
 * (partidos jugados fuera de fecha) no abren fechas nuevas. No se limita a
 * `ZONE_ROUNDS`: si hiciera falta mas, el invariante lo detecta.
 */
export function deriveRegularRounds(
	fixtures: Array<NormalizedFixture & { _stage?: number | null }>,
): void {
	const byPhase = new Map<string, typeof fixtures>();
	for (const f of fixtures) {
		if ((f._stage ?? null) !== null || !f.phaseHint) continue;
		const list = byPhase.get(f.phaseHint) ?? [];
		list.push(f);
		byPhase.set(f.phaseHint, list);
	}
	for (const list of byPhase.values()) {
		list.sort(
			(a, b) =>
				a.kickoffUtc.localeCompare(b.kickoffUtc) ||
				a.externalId.localeCompare(b.externalId),
		);
		const busy: Array<Set<string>> = [];
		for (const f of list) {
			let r = 0;
			while (busy[r]?.has(f.homeTeamExtId) || busy[r]?.has(f.awayTeamExtId))
				r++;
			busy[r] ??= new Set();
			busy[r].add(f.homeTeamExtId);
			busy[r].add(f.awayTeamExtId);
			f.round = r + 1;
		}
	}
}

function stat(
	stats: Array<{ name: string; value?: number }>,
	name: string,
): number | null {
	const v = stats.find((s) => s.name === name)?.value;
	return typeof v === "number" ? Math.trunc(v) : null;
}

export function normalizeStandings(
	data: EspnStandings,
	phase: string,
): NormalizedStanding[] {
	const rows: NormalizedStanding[] = [];
	for (const child of data.children) {
		const group = /([A-Z])\s*$/.exec(child.name)?.[1] ?? child.name;
		for (const e of child.standings.entries) {
			rows.push(
				normalizedStandingSchema.parse({
					phaseHint: phase,
					group,
					teamExtId: e.team.id,
					position: stat(e.stats, "rank"),
					played: stat(e.stats, "gamesPlayed") ?? 0,
					points: stat(e.stats, "points") ?? 0,
					won: stat(e.stats, "wins"),
					drawn: stat(e.stats, "ties"),
					lost: stat(e.stats, "losses"),
					goalsFor: stat(e.stats, "pointsFor"),
					goalsAgainst: stat(e.stats, "pointsAgainst"),
				}),
			);
		}
	}
	return rows;
}

function schemaError(
	raw: unknown,
	error: { issues: Array<{ path: PropertyKey[]; message: string }> },
	what: string,
) {
	const issues = error.issues
		.slice(0, 5)
		.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`);
	return new SourceError(
		"schema_error",
		`espn ${what}: el payload no valida`,
		"espn",
		raw,
		issues,
	);
}

export const espnAdapter: SourceAdapter = {
	name: "espn",
	capabilities: {
		fixtures: true,
		standings: true,
		groups: true,
		relegation: false,
		kickoffIsUtc: true,
	},
	async fetchSnapshot(ctx: SnapshotContext): Promise<SourceSnapshot> {
		const warnings: string[] = [];
		const raw: unknown[] = [];

		const scoreboardRaw = await ctx.http.getJson(
			"espn",
			`${BASE}/site/v2/sports/soccer/arg.1/scoreboard?dates=${ctx.seasonYear}&limit=1000`,
		);
		raw.push(scoreboardRaw);
		const parsed = espnScoreboardSchema.safeParse(scoreboardRaw);
		if (!parsed.success)
			throw schemaError(scoreboardRaw, parsed.error, "scoreboard");
		if (parsed.data.leagues[0].season.year !== ctx.seasonYear)
			warnings.push(
				`espn: la temporada devuelta (${parsed.data.leagues[0].season.year}) difiere de la pedida (${ctx.seasonYear})`,
			);
		let fixtures: NormalizedFixture[];
		try {
			fixtures = normalizeScoreboard(parsed.data, warnings);
		} catch (e) {
			throw new SourceError(
				"schema_error",
				`espn: normalizacion fallida: ${(e as Error).message}`,
				"espn",
				scoreboardRaw,
				[(e as Error).message.slice(0, 300)],
			);
		}
		warnings.push(
			"espn: la fecha (round) de zonas se deriva (primera fecha libre para ambos equipos); la fuente no la informa",
		);

		const standings: NormalizedStanding[] = [];
		if (ctx.withStandings) {
			for (const { seasonType, phase } of STANDINGS_TYPES) {
				try {
					const stRaw = await ctx.http.getJson(
						"espn",
						`${BASE}/v2/sports/soccer/arg.1/standings?season=${ctx.seasonYear}&seasontype=${seasonType}`,
					);
					raw.push(stRaw);
					const st = espnStandingsSchema.safeParse(stRaw);
					if (!st.success) {
						warnings.push(
							`espn: standings tipo ${seasonType} sin datos validos (${phase})`,
						);
						continue;
					}
					standings.push(...normalizeStandings(st.data, phase));
				} catch (e) {
					warnings.push(
						`espn: standings tipo ${seasonType} fallo: ${(e as Error).message}`,
					);
				}
			}
		}

		return {
			source: "espn",
			fetchedAt: ctx.now.toISOString(),
			fixtures,
			standings,
			relegation: [],
			warnings,
			raw,
		};
	},
};
