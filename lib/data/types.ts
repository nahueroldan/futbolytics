import type { MatchLite, Outcome } from "@/lib/analytics/matches";

export interface TeamRef {
	id: string;
	name: string;
	slug: string;
	shortCode: string | null;
}

export interface Season {
	id: string;
	name: string;
}

export type PhaseKind = "regular" | "playoff" | "desempate";

export interface Phase {
	id: string;
	slug: string;
	name: string;
	kind: PhaseKind;
	/** ISO del primer partido. */
	startsAt: string;
}

export interface StandingRow {
	position: number;
	team: TeamRef;
	points: number;
	played: number;
	won: number;
	drawn: number;
	lost: number;
	goalsFor: number;
	goalsAgainst: number;
	goalDifference: number;
	group: string | null;
	form: Outcome[];
	tieUnresolved: boolean;
}

export interface Match extends MatchLite {
	round: number;
	phaseSlug: string;
	phaseKind: PhaseKind;
	/** Clave de catalogo ("ar/liga-profesional") de la competencia del partido. */
	competitionKey?: string;
	home: TeamRef;
	away: TeamRef;
}

export interface SeasonContext {
	season: Season;
	/** Fases con partidos, en orden cronologico. */
	phases: Phase[];
	/** La ultima fase ya iniciada. */
	currentPhase: Phase;
	/** Fase de zonas cuyas tablas se muestran. */
	standingsPhase: Phase | null;
	/** Clasificados por zona a playoffs (derivado de los datos), o null. */
	qualifiersPerZone: number | null;
}

export type MatchEventType =
	| "goal"
	| "penalty_goal"
	| "own_goal"
	| "yellow_card"
	| "red_card";

/** Gol o tarjeta de un partido (ESPN). El jugador es texto: no se mapea a `players`. */
export interface MatchEvent {
	id: string;
	fixtureId: string;
	/** Equipo al que se acredita (en un gol en contra, el que suma el gol). */
	teamId: string;
	type: MatchEventType;
	minute: number;
	minuteExtra: number | null;
	playerName: string | null;
	jersey: number | null;
}

/** Eventos por id de partido; sin clave = no hay detalle cargado. */
export type MatchEventsByFixture = Record<string, MatchEvent[]>;
