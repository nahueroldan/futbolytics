import type { HttpClient } from "../lib/http";
import {
	espnLineupPlayerSchema,
	espnLineupTeamSchema,
	espnSummarySchema,
} from "./espn-lineup.schema";
import {
	cleanPositionCode,
	deriveMinutes,
	extractPlayMinutes,
	matchEndMinute,
	parseClockMinute,
	positionGroupFromCode,
} from "./lineup-maps";
import { type PositionGroup, parseJersey } from "./roster-maps";
import { SourceError } from "./types";

const BASE = "https://site.api.espn.com/apis";

/** Stats de un jugador en el partido (columnas de `match_lineup_players`). */
export interface LineupStats {
	goals: number;
	assists: number;
	yellowCards: number;
	redCards: number;
	shots: number;
	shotsOnTarget: number;
	foulsCommitted: number;
	foulsSuffered: number;
	saves: number;
	ownGoals: number;
	offsides: number;
}

/** Jugador de una alineacion, normalizado e independiente del formato de ESPN. */
export interface LineupPlayer {
	/** Id de ESPN (`source_mappings.external_id`). */
	externalId: string;
	name: string;
	shortName: string | null;
	shirtNumber: number | null;
	isStarter: boolean;
	/** 1..11 solo en titulares. */
	formationPlace: number | null;
	/** Codigo fino de ESPN (G, CD-L, SUB...), `null` si falta. */
	positionCode: string | null;
	positionGroup: PositionGroup | null;
	minutes: number | null;
	subbedInMinute: number | null;
	subbedOutMinute: number | null;
	stats: LineupStats;
}

export interface TeamLineup {
	/** Id de ESPN del equipo (`rosters[].team.id`). */
	teamExtId: string | null;
	/** Formacion tal cual la informa ESPN (se valida despues). */
	formation: string | null;
	players: LineupPlayer[];
	/** Problemas de forma: jugadores sin id o sin nombre, equipo sin id. */
	issues: string[];
	/** Hay al menos un titular: si no, ESPN todavia no publico la alineacion. */
	published: boolean;
}

export interface LineupSnapshot {
	/** Id de evento que declara la respuesta (para detectar respuestas cruzadas). */
	payloadEventId: string | null;
	statusName: string | null;
	/** `null` si la respuesta no informa el estado. */
	completed: boolean | null;
	/** Fin del partido usado para derivar minutos (90 o 120). */
	endMinute: number;
	teams: TeamLineup[];
}

export function summaryUrl(leagueSlug: string, eventId: string): string {
	return `${BASE}/site/v2/sports/soccer/${leagueSlug}/summary?event=${encodeURIComponent(eventId)}`;
}

/**
 * Pide el resumen de un partido (~400 KB). Sin reintentos ante 429 (403 tampoco
 * se reintenta): el llamador corta la etapa. Va por el `HttpClient` compartido:
 * User-Agent honesto e intervalo minimo entre requests.
 */
export function fetchSummary(
	http: HttpClient,
	leagueSlug: string,
	eventId: string,
): Promise<unknown> {
	return http.getJson("espn", summaryUrl(leagueSlug, eventId), {
		retryOn429: false,
	});
}

const statInt = (
	stats: ReadonlyArray<{ name: string; value?: number | string | null }>,
	name: string,
): number => {
	const raw = stats.find((s) => s.name === name)?.value;
	const n = typeof raw === "string" ? Number(raw) : raw;
	return typeof n === "number" && Number.isFinite(n)
		? Math.min(Math.max(0, Math.trunc(n)), 32_000)
		: 0;
};

/**
 * Valida y normaliza el resumen de un partido. Un problema de forma de la
 * respuesta completa lanza `SourceError("schema_error")`; los de un equipo o un
 * jugador quedan en `TeamLineup.issues` (invalidan SOLO a ese equipo).
 * `rosters` ausente o vacio no es error: la alineacion todavia no esta publicada.
 */
export function normalizeLineups(
	raw: unknown,
	eventId: string,
): LineupSnapshot {
	const top = espnSummarySchema.safeParse(raw);
	if (!top.success)
		throw new SourceError(
			"schema_error",
			`espn summary ${eventId}: respuesta invalida`,
			"espn",
			raw,
			top.error.issues
				.slice(0, 5)
				.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`),
		);

	const status = top.data.header?.competitions?.[0]?.status?.type;
	const statusName = status?.name ?? null;
	const endMinute = matchEndMinute(statusName);

	const teams: TeamLineup[] = [];
	for (const [t, item] of (top.data.rosters ?? []).entries()) {
		const parsedTeam = espnLineupTeamSchema.safeParse(item);
		if (!parsedTeam.success) {
			const first = parsedTeam.error.issues[0];
			teams.push({
				teamExtId: null,
				formation: null,
				players: [],
				issues: [`rosters[${t}].${first.path.join(".")}: ${first.message}`],
				published: false,
			});
			continue;
		}
		const issues: string[] = [];
		const players: LineupPlayer[] = [];
		const teamExtId = parsedTeam.data.team?.id ?? null;
		if (teamExtId === null) issues.push(`rosters[${t}]: sin team.id`);

		for (const [i, entry] of (parsedTeam.data.roster ?? []).entries()) {
			const parsed = espnLineupPlayerSchema.safeParse(entry);
			if (!parsed.success) {
				const first = parsed.error.issues[0];
				issues.push(
					`rosters[${t}].roster[${i}].${first.path.join(".")}: ${first.message}`,
				);
				continue;
			}
			const a = parsed.data;
			const name = (a.athlete.fullName ?? a.athlete.displayName)?.trim();
			if (!name) {
				issues.push(`rosters[${t}].roster[${i}]: jugador sin nombre`);
				continue;
			}
			const isStarter = a.starter === true;
			const place = Number.parseInt(String(a.formationPlace ?? ""), 10);
			const positionCode = cleanPositionCode(a.position?.abbreviation);
			const plays = extractPlayMinutes(
				(a.plays ?? []).map((p) => ({
					minute: parseClockMinute(p.clock?.displayValue),
					substitution: p.substitution === true,
					redCard: p.redCard === true,
				})),
			);
			const subbedIn = a.subbedIn === true;
			const subbedOut = a.subbedOut === true;
			// Un suplente que entra y sale tiene dos cambios; con uno solo no se sabe cual es.
			const subs = plays.substitutions;
			const inMinute = !isStarter && subbedIn ? (subs[0] ?? null) : null;
			const outMinute =
				subbedOut && subs.length >= (isStarter ? 1 : 2)
					? (subs.at(-1) ?? null)
					: null;
			const derived = deriveMinutes(
				{
					isStarter,
					subbedIn,
					subbedOut,
					inMinute,
					outMinute,
					redMinute: plays.redCard,
				},
				endMinute,
			);
			const stats = a.stats ?? [];
			players.push({
				externalId: a.athlete.id,
				name,
				shortName: a.athlete.shortName?.trim() || null,
				shirtNumber: parseJersey(a.jersey),
				isStarter,
				formationPlace: isStarter && Number.isFinite(place) ? place : null,
				positionCode,
				positionGroup: positionGroupFromCode(positionCode),
				minutes: derived.minutes,
				subbedInMinute: derived.subbedInMinute,
				subbedOutMinute: derived.subbedOutMinute,
				stats: {
					goals: statInt(stats, "totalGoals"),
					assists: statInt(stats, "goalAssists"),
					yellowCards: statInt(stats, "yellowCards"),
					redCards: statInt(stats, "redCards"),
					shots: statInt(stats, "totalShots"),
					shotsOnTarget: statInt(stats, "shotsOnTarget"),
					foulsCommitted: statInt(stats, "foulsCommitted"),
					foulsSuffered: statInt(stats, "foulsSuffered"),
					saves: statInt(stats, "saves"),
					ownGoals: statInt(stats, "ownGoals"),
					offsides: statInt(stats, "offsides"),
				},
			});
		}
		teams.push({
			teamExtId,
			formation: parsedTeam.data.formation?.trim() || null,
			players,
			issues,
			published: players.some((p) => p.isStarter),
		});
	}

	return {
		payloadEventId: top.data.header?.id ?? null,
		statusName,
		completed: status?.completed ?? null,
		endMinute,
		teams,
	};
}
