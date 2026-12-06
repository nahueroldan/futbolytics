import { AR_LIGA_PROFESIONAL } from "../profiles/ar-liga-profesional";
import type { CompetitionProfile } from "../profiles/types";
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
	type DiscardedDuplicate,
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

/**
 * Slug de season de ESPN -> fase interna y ronda (solo playoffs), segun el mapa
 * del perfil de la competencia (por defecto la Liga Profesional).
 */
export function phaseFromEspnSlug(
	slug: string,
	profile: CompetitionProfile = AR_LIGA_PROFESIONAL,
): { phase: string; stage: number | null } | null {
	return Object.hasOwn(profile.espn.seasonSlugs, slug)
		? profile.espn.seasonSlugs[slug]
		: null;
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

/** Penales de un competidor (`shootoutScore`, numero o texto), o null si no hay. */
function parseShootout(raw: number | string | undefined): number | null {
	if (raw === undefined) return null;
	return parseScore(String(raw));
}

/** Prioridad de un estado al elegir entre duplicados: finished > live > scheduled > postponed. */
const STATUS_RANK: Record<NormalizedFixture["status"], number> = {
	finished: 4,
	live: 3,
	scheduled: 2,
	postponed: 1,
	cancelled: 0,
};

/**
 * Clave estable de un cruce de ida y vuelta: fase + ids de los dos equipos
 * ordenados, igual en la ida y en la vuelta (la localia se invierte).
 */
export function tieKeyOf(phase: string, a: string, b: string): string {
	const [x, y] = [a, b].sort();
	return `${phase}:${x}:${y}`;
}

/**
 * ESPN a veces publica un partido reprogramado con un id nuevo y deja el viejo
 * como postergado: mismo par local/visitante en la misma fase. Se conserva el de
 * mejor estado (finished > live > scheduled > postponed; a igual estado, el de
 * kickoff mas tardio y luego el id mayor) para no perder el resultado jugado.
 * Los descartados se devuelven en `duplicates` (incidencia informativa).
 */
export function dedupeFixtures<T extends NormalizedFixture>(
	fixtures: T[],
	duplicates: DiscardedDuplicate[],
): T[] {
	const better = (a: T, b: T) =>
		STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
		a.kickoffUtc.localeCompare(b.kickoffUtc) ||
		a.externalId.localeCompare(b.externalId);
	const chosen = new Map<string, T>();
	for (const f of fixtures) {
		if (!f.phaseHint) continue;
		const k = `${f.phaseHint}|${f.homeTeamExtId}|${f.awayTeamExtId}`;
		const prev = chosen.get(k);
		if (!prev) {
			chosen.set(k, f);
			continue;
		}
		const [keep, drop] = better(f, prev) > 0 ? [f, prev] : [prev, f];
		chosen.set(k, keep);
		duplicates.push({
			phaseHint: f.phaseHint,
			homeTeamExtId: f.homeTeamExtId,
			awayTeamExtId: f.awayTeamExtId,
			kept: { externalId: keep.externalId, status: keep.status },
			discarded: { externalId: drop.externalId, status: drop.status },
		});
	}
	const kept = new Set(chosen.values());
	return fixtures.filter((f) => !f.phaseHint || kept.has(f));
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
	profile: CompetitionProfile = AR_LIGA_PROFESIONAL,
	duplicates: DiscardedDuplicate[] = [],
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
		const phase = phaseFromEspnSlug(ev.season.slug, profile);
		if (!phase)
			warnings.push(
				`espn: season slug desconocido "${ev.season.slug}" (evento ${ev.id})`,
			);
		const hp = parseShootout(home.shootoutScore);
		const ap = parseShootout(away.shootoutScore);
		const hasPens = hp !== null && ap !== null;
		if ((hp === null) !== (ap === null))
			warnings.push(
				`espn: evento ${ev.id} con penales de un solo equipo, omitidos`,
			);
		const legValue = comp.leg?.value;
		const leg = legValue === 1 || legValue === 2 ? legValue : null;
		if (legValue !== undefined && leg === null)
			warnings.push(
				`espn: evento ${ev.id} con leg desconocido (${legValue}), omitido`,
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
			homePenalties: hasScore && hasPens ? hp : null,
			awayPenalties: hasScore && hasPens ? ap : null,
			leg,
			// Solo en eliminatorias de ida y vuelta; en fases de zonas (stage null)
			// el mismo par se repite sin ser un cruce.
			tieKey:
				leg !== null && phase?.stage != null
					? tieKeyOf(phase.phase, home.team.id, away.team.id)
					: null,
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

	// Antes de derivar fechas: un postergado duplicado no debe ocupar una fecha.
	const unique = dedupeFixtures(base, duplicates);
	for (const d of duplicates)
		warnings.push(
			`espn: partido duplicado (${d.phaseHint} ${d.homeTeamExtId}-${d.awayTeamExtId}): se conserva ${d.kept.externalId} (${d.kept.status}) y se descarta ${d.discarded.externalId} (${d.discarded.status})`,
		);
	deriveRegularRounds(unique);
	return unique.map(({ _stage, ...f }) => normalizedFixtureSchema.parse(f));
}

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

/**
 * Valida que el scoreboard sea de la temporada pedida. ESPN devuelve en
 * `leagues[0].season.year` la temporada VIGENTE (2026 aun con `dates=2024`), asi que
 * cuando hay eventos se valida contra `events[].season.year`; `leagues[0]` solo se usa
 * si no hay eventos. Devuelve el warning o `null`.
 */
export function scoreboardYearMismatch(
	data: EspnScoreboard,
	seasonYear: number,
): string | null {
	if (data.events.length === 0) {
		const y = data.leagues[0].season.year;
		return y === seasonYear
			? null
			: `espn: la temporada devuelta (${y}) difiere de la pedida (${seasonYear})`;
	}
	const years = [...new Set(data.events.map((e) => e.season.year))];
	return years.length === 1 && years[0] === seasonYear
		? null
		: `espn: los eventos son de la temporada ${years.join("/")}, no de la pedida (${seasonYear})`;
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
		const profile = ctx.profile ?? AR_LIGA_PROFESIONAL;
		const espnLeague = profile.espn.leagueSlug;
		const warnings: string[] = [];
		const raw: unknown[] = [];

		const scoreboardRaw = await ctx.http.getJson(
			"espn",
			`${BASE}/site/v2/sports/soccer/${espnLeague}/scoreboard?dates=${ctx.seasonYear}&limit=1000`,
		);
		raw.push(scoreboardRaw);
		const parsed = espnScoreboardSchema.safeParse(scoreboardRaw);
		if (!parsed.success)
			throw schemaError(scoreboardRaw, parsed.error, "scoreboard");
		const yearMismatch = scoreboardYearMismatch(parsed.data, ctx.seasonYear);
		if (yearMismatch) warnings.push(yearMismatch);
		let fixtures: NormalizedFixture[];
		const duplicates: DiscardedDuplicate[] = [];
		try {
			fixtures = normalizeScoreboard(
				parsed.data,
				warnings,
				profile,
				duplicates,
			);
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
			for (const { seasonType, phase } of profile.espn.standingsTypes) {
				try {
					const stRaw = await ctx.http.getJson(
						"espn",
						`${BASE}/v2/sports/soccer/${espnLeague}/standings?season=${ctx.seasonYear}&seasontype=${seasonType}`,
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
			duplicates,
			raw,
		};
	},
};
