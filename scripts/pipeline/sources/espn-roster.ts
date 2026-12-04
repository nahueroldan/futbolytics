import type { HttpClient } from "../lib/http";
import {
	espnRosterAthleteSchema,
	espnRosterResponseSchema,
} from "./espn-roster.schema";
import {
	type CountryInfo,
	countryFromEspn,
	inchesToCm,
	type PositionGroup,
	parseBirthDate,
	parseJersey,
	positionGroup,
	poundsToKg,
} from "./roster-maps";
import { SourceError } from "./types";

const BASE = "https://site.api.espn.com/apis";

/** Jugador del plantel, normalizado e independiente del formato de ESPN. */
export interface RosterPlayer {
	/** Id de ESPN (`source_mappings.external_id`). */
	externalId: string;
	name: string;
	shortName: string | null;
	/** `YYYY-MM-DD` o `null`. */
	dateOfBirth: string | null;
	/** Pais resuelto desde la abreviatura de ESPN; `null` si falta o es desconocido. */
	country: CountryInfo | null;
	heightCm: number | null;
	weightKg: number | null;
	/** Dorsal 1..99 o `null`. */
	shirtNumber: number | null;
	position: PositionGroup | null;
}

export interface RosterSnapshot {
	/** Id de ESPN del equipo pedido. */
	teamExtId: string;
	/** Id de equipo que declara la respuesta (para detectar respuestas cruzadas). */
	payloadTeamExtId: string | null;
	players: RosterPlayer[];
}

export function rosterUrl(leagueSlug: string, teamExtId: string): string {
	return `${BASE}/site/v2/sports/soccer/${leagueSlug}/teams/${encodeURIComponent(teamExtId)}/roster`;
}

/**
 * Pide el roster de un equipo. Sin reintentos ante 429 (403 tampoco se reintenta):
 * el llamador decide cortar la corrida. Va por el `HttpClient` compartido, asi que
 * respeta el User-Agent honesto y el intervalo minimo entre requests.
 */
export function fetchRoster(
	http: HttpClient,
	leagueSlug: string,
	teamExtId: string,
): Promise<unknown> {
	return http.getJson("espn", rosterUrl(leagueSlug, teamExtId), {
		retryOn429: false,
	});
}

/**
 * Valida y normaliza una respuesta de roster. Cualquier jugador sin `id` o
 * `fullName` invalida el equipo entero (no se escribe parcial): un id perdido
 * se leeria despues como una baja. Lanza `SourceError("schema_error")`.
 */
export function normalizeRoster(
	raw: unknown,
	teamExtId: string,
	now: Date = new Date(),
): RosterSnapshot {
	const top = espnRosterResponseSchema.safeParse(raw);
	if (!top.success)
		throw new SourceError(
			"schema_error",
			`espn roster ${teamExtId}: respuesta invalida`,
			"espn",
			raw,
			top.error.issues
				.slice(0, 5)
				.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`),
		);

	const players: RosterPlayer[] = [];
	const issues: string[] = [];
	top.data.athletes.forEach((item, index) => {
		const parsed = espnRosterAthleteSchema.safeParse(item);
		if (!parsed.success) {
			const first = parsed.error.issues[0];
			issues.push(
				`athletes[${index}].${first.path.join(".")}: ${first.message}`,
			);
			return;
		}
		const a = parsed.data;
		players.push({
			externalId: a.id,
			name: a.fullName,
			shortName: a.shortName?.trim() || null,
			dateOfBirth: parseBirthDate(a.dateOfBirth, now),
			country: countryFromEspn(a.citizenshipCountry?.abbreviation),
			heightCm: inchesToCm(a.height),
			weightKg: poundsToKg(a.weight),
			shirtNumber: parseJersey(a.jersey),
			position: positionGroup(a.position?.abbreviation),
		});
	});
	if (issues.length > 0)
		throw new SourceError(
			"schema_error",
			`espn roster ${teamExtId}: ${issues.length} jugador(es) invalidos`,
			"espn",
			raw,
			issues.slice(0, 5),
		);

	return {
		teamExtId,
		payloadTeamExtId: top.data.team?.id ?? null,
		players,
	};
}
