import { z } from "zod";
import type { HttpClient } from "../lib/http";
import type { CompetitionProfile } from "../profiles/types";

export const SOURCE_NAMES = ["promiedos", "espn"] as const;
export type SourceName = (typeof SOURCE_NAMES)[number];

export const FIXTURE_STATUSES = [
	"scheduled",
	"live",
	"finished",
	"postponed",
	"cancelled",
] as const;

const score = z.number().int().min(0).nullable();

export const MATCH_EVENT_TYPES = [
	"goal",
	"penalty_goal",
	"own_goal",
	"yellow_card",
	"red_card",
] as const;
export type MatchEventType = (typeof MATCH_EVENT_TYPES)[number];

/**
 * Gol o tarjeta de un partido. `teamExtId` es el equipo al que se acredita el
 * evento: en un gol en contra, el equipo que suma el gol (como lo informa ESPN).
 * El jugador va como texto; el dorsal solo si la fuente lo informa.
 */
export const normalizedMatchEventSchema = z.object({
	/** Clave idempotente dentro del partido: `<id del partido>:<orden>`. */
	externalId: z.string().min(1),
	/** Orden cronologico dentro del partido (desde 0). */
	seq: z.number().int().min(0),
	type: z.enum(MATCH_EVENT_TYPES),
	teamExtId: z.string().min(1),
	minute: z.number().int().min(0),
	minuteExtra: z.number().int().min(0).nullable(),
	playerName: z.string().min(1).nullable(),
	jersey: z.number().int().min(0).max(999).nullable(),
});
export type NormalizedMatchEvent = z.infer<typeof normalizedMatchEventSchema>;

/** Partido normalizado, independiente de la fuente. */
export const normalizedFixtureSchema = z
	.object({
		externalId: z.string().min(1),
		homeTeamExtId: z.string().min(1),
		awayTeamExtId: z.string().min(1),
		/** ISO 8601 con offset (siempre se normaliza a UTC, sufijo Z). */
		kickoffUtc: z.iso.datetime({ offset: true }),
		round: z.number().int().min(1),
		/** Slug de fase (`apertura`, `clausura-playoffs`, ...). */
		phaseHint: z.string().min(1).nullable(),
		status: z.enum(FIXTURE_STATUSES),
		homeScore: score,
		awayScore: score,
		/**
		 * Tanda de penales (ambos o ninguno). Opcional: la mayoria de los partidos no
		 * se define por penales y algunas fuentes no los informan.
		 */
		homePenalties: score.optional(),
		awayPenalties: score.optional(),
		/** Partido de un cruce de ida y vuelta (1 o 2); `null`/ausente = partido unico. */
		leg: z
			.union([z.literal(1), z.literal(2)])
			.nullable()
			.optional(),
		/**
		 * Clave estable del cruce, igual en la ida y en la vuelta: fase + ids de los
		 * dos equipos ordenados. Solo en eliminatorias de ida y vuelta.
		 */
		tieKey: z.string().min(1).nullable().optional(),
		/**
		 * Goles y tarjetas. `undefined`/`null` = la fuente no trajo detalle para este
		 * partido (no borrar lo guardado); `[]` = detalle presente y sin eventos.
		 */
		events: z.array(normalizedMatchEventSchema).nullable().optional(),
	})
	.refine(
		(f) =>
			f.status !== "finished" || (f.homeScore !== null && f.awayScore !== null),
		{ message: "un partido finished exige ambos scores" },
	)
	.refine((f) => (f.homePenalties == null) === (f.awayPenalties == null), {
		message: "los penales se informan para ambos equipos o para ninguno",
	});
export type NormalizedFixture = z.infer<typeof normalizedFixtureSchema>;

/** Fila de tabla de posiciones de una fase regular, tal como la reporta la fuente. */
export const normalizedStandingSchema = z.object({
	phaseHint: z.string().min(1).nullable(),
	/** Zona: "A" o "B". */
	group: z.string().min(1),
	teamExtId: z.string().min(1),
	position: z.number().int().min(1).nullable(),
	played: z.number().int().min(0),
	points: z.number().int(),
	won: z.number().int().min(0).nullable(),
	drawn: z.number().int().min(0).nullable(),
	lost: z.number().int().min(0).nullable(),
	goalsFor: z.number().int().min(0).nullable(),
	goalsAgainst: z.number().int().min(0).nullable(),
});
export type NormalizedStanding = z.infer<typeof normalizedStandingSchema>;

/** Tabla de promedios / descenso, si la fuente la entrega. */
export const normalizedRelegationSchema = z.object({
	teamExtId: z.string().min(1),
	points: z.number().int(),
	played: z.number().int().min(0),
});
export type NormalizedRelegation = z.infer<typeof normalizedRelegationSchema>;

export interface SourceCapabilities {
	fixtures: boolean;
	standings: boolean;
	/** Entrega zonas A/B por equipo. */
	groups: boolean;
	relegation: boolean;
	/** El kickoff viene en UTC explícito (ESPN) o hay que interpretarlo (Promiedos). */
	kickoffIsUtc: boolean;
}

export interface SnapshotContext {
	http: HttpClient;
	/** Año de la temporada a consultar (p. ej. 2026). */
	seasonYear: number;
	/** Pedir también la tabla de posiciones (full/backfill). */
	withStandings: boolean;
	/** Torneo en curso, para fuentes que no lo informan (`apertura` | `clausura`). */
	tournament?: "apertura" | "clausura";
	/** Perfil de la competencia (slug de liga y mapas de ESPN); sin el, la Liga Profesional. */
	profile?: CompetitionProfile;
	now: Date;
}

/**
 * Partido publicado dos veces por la fuente (mismo par local/visitante en la
 * misma fase, p. ej. un postergado reprogramado con id nuevo) que se descarto
 * al normalizar. Se registra como incidencia informativa al escribir.
 */
export interface DiscardedDuplicate {
	phaseHint: string;
	homeTeamExtId: string;
	awayTeamExtId: string;
	kept: { externalId: string; status: NormalizedFixture["status"] };
	discarded: { externalId: string; status: NormalizedFixture["status"] };
}

export interface SourceSnapshot {
	source: SourceName;
	fetchedAt: string;
	fixtures: NormalizedFixture[];
	standings: NormalizedStanding[];
	relegation: NormalizedRelegation[];
	warnings: string[];
	/** Duplicados de la fuente descartados al normalizar (opcional). */
	duplicates?: DiscardedDuplicate[];
	/** Payloads crudos tal como se recibieron (para hash y artefactos). */
	raw: unknown[];
}

export interface SourceAdapter {
	name: SourceName;
	capabilities: SourceCapabilities;
	fetchSnapshot(ctx: SnapshotContext): Promise<SourceSnapshot>;
}

export type SourceErrorKind =
	| "schema_error"
	| "invariant_error"
	/** Muy pocos partidos con equipos mapeables (ver `MIN_MAPPABLE_RATIO`). */
	| "low_coverage";

/** Error de una fuente; `raw` se guarda como artefacto cuando existe. */
export class SourceError extends Error {
	constructor(
		readonly kind: SourceErrorKind,
		message: string,
		readonly source: SourceName,
		readonly raw?: unknown,
		readonly issues: string[] = [],
	) {
		super(message);
		this.name = "SourceError";
	}
}
