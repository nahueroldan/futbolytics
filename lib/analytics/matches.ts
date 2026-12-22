/**
 * Funciones puras sobre partidos: forma, rendimiento local/visitante, H2H y
 * rotulado de playoffs. No tocan la base: reciben partidos ya cargados.
 */

export type Outcome = "W" | "D" | "L";

export type MatchStatus =
	| "scheduled"
	| "live"
	| "finished"
	| "postponed"
	| "cancelled";

export interface MatchLite {
	id: string;
	/** ISO 8601. */
	date: string;
	status: MatchStatus;
	homeId: string;
	awayId: string;
	homeScore: number | null;
	awayScore: number | null;
	/** Tanda de penales (ambos o ninguno); ausente si el partido no se definio asi. */
	homePenalties?: number | null;
	awayPenalties?: number | null;
	/** Pierna de un cruce de ida y vuelta (1 o 2); ausente en partido unico. */
	leg?: number | null;
	/** Clave del cruce de ida y vuelta (igual en ambas piernas). */
	tieKey?: string | null;
}

export interface Record5 {
	played: number;
	won: number;
	drawn: number;
	lost: number;
	goalsFor: number;
	goalsAgainst: number;
	points: number;
}

export function isPlayed(m: MatchLite): boolean {
	return (
		m.status === "finished" && m.homeScore !== null && m.awayScore !== null
	);
}

/** Resultado de `teamId` en el partido, o null si no se jugo o no participo. */
export function outcomeFor(m: MatchLite, teamId: string): Outcome | null {
	if (!isPlayed(m)) return null;
	const isHome = m.homeId === teamId;
	if (!isHome && m.awayId !== teamId) return null;
	const gf = (isHome ? m.homeScore : m.awayScore) as number;
	const ga = (isHome ? m.awayScore : m.homeScore) as number;
	if (gf > ga) return "W";
	if (gf === ga) return "D";
	return "L";
}

function byDateAsc(a: MatchLite, b: MatchLite): number {
	return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
}

/** Ultimos `n` resultados jugados de `teamId`, del mas viejo al mas reciente. */
export function recentForm(
	matches: MatchLite[],
	teamId: string,
	n: number,
): Outcome[] {
	return matches
		.filter((m) => outcomeFor(m, teamId) !== null)
		.sort(byDateAsc)
		.slice(-n)
		.map((m) => outcomeFor(m, teamId) as Outcome);
}

const emptyRecord = (): Record5 => ({
	played: 0,
	won: 0,
	drawn: 0,
	lost: 0,
	goalsFor: 0,
	goalsAgainst: 0,
	points: 0,
});

/**
 * Balance de `teamId` en los partidos dados (puntos 3/1/0). `venue` limita a
 * local o visitante; `last` toma solo los ultimos N jugados.
 */
export function teamRecord(
	matches: MatchLite[],
	teamId: string,
	opts: { venue?: "home" | "away"; last?: number } = {},
): Record5 {
	let played = matches
		.filter((m) => outcomeFor(m, teamId) !== null)
		.filter((m) =>
			opts.venue === "home"
				? m.homeId === teamId
				: opts.venue === "away"
					? m.awayId === teamId
					: true,
		)
		.sort(byDateAsc);
	if (opts.last !== undefined) played = played.slice(-opts.last);

	const rec = emptyRecord();
	for (const m of played) {
		const isHome = m.homeId === teamId;
		const gf = (isHome ? m.homeScore : m.awayScore) as number;
		const ga = (isHome ? m.awayScore : m.homeScore) as number;
		rec.played += 1;
		rec.goalsFor += gf;
		rec.goalsAgainst += ga;
		if (gf > ga) {
			rec.won += 1;
			rec.points += 3;
		} else if (gf === ga) {
			rec.drawn += 1;
			rec.points += 1;
		} else {
			rec.lost += 1;
		}
	}
	return rec;
}

export interface HeadToHead<M extends MatchLite = MatchLite> {
	played: number;
	winsA: number;
	draws: number;
	winsB: number;
	goalsA: number;
	goalsB: number;
	/** Partidos jugados entre A y B, del mas reciente al mas viejo. */
	matches: M[];
}

/** Balance directo entre dos equipos, sin importar quien fue local. */
export function headToHead<M extends MatchLite>(
	matches: M[],
	teamA: string,
	teamB: string,
): HeadToHead<M> {
	const between = matches
		.filter(
			(m) =>
				isPlayed(m) &&
				((m.homeId === teamA && m.awayId === teamB) ||
					(m.homeId === teamB && m.awayId === teamA)),
		)
		.sort((a, b) => byDateAsc(b, a));

	const out: HeadToHead<M> = {
		played: between.length,
		winsA: 0,
		draws: 0,
		winsB: 0,
		goalsA: 0,
		goalsB: 0,
		matches: between,
	};
	for (const m of between) {
		const aHome = m.homeId === teamA;
		const ga = (aHome ? m.homeScore : m.awayScore) as number;
		const gb = (aHome ? m.awayScore : m.homeScore) as number;
		out.goalsA += ga;
		out.goalsB += gb;
		if (ga > gb) out.winsA += 1;
		else if (ga === gb) out.draws += 1;
		else out.winsB += 1;
	}
	return out;
}

export type PlayoffStage =
	| "treintaidosavos"
	| "dieciseisavos"
	| "octavos"
	| "cuartos"
	| "semifinal"
	| "final";

const STAGES: PlayoffStage[] = ["octavos", "cuartos", "semifinal", "final"];

/** Etapas de las copas con mas rondas (Copa Argentina), desde la primera. */
const LONG_STAGES: PlayoffStage[] = [
	"treintaidosavos",
	"dieciseisavos",
	"octavos",
	"cuartos",
	"semifinal",
	"final",
];

/** Instancia de un playoff segun su fecha derivada (1 = octavos ... 4 = final). */
export function playoffStage(round: number): PlayoffStage | null {
	return STAGES[round - 1] ?? null;
}

/** Instancia de un partido de playoff/eliminatoria; `previa` lleva el numero de fase (`n`). */
export type MatchStage =
	| { key: PlayoffStage }
	| { key: "previa"; n: number }
	| null;

/**
 * Instancia de un partido segun su fase y su ronda derivada. Fases de zonas
 * (`kind` distinto de `playoff`) => null (se muestran como "Fecha N"). `final`
 * (Libertadores: partido unico, fase propia) => final; `previa` (rondas previas)
 * => "Fase previa N"; el resto (playoffs de la LPF y `eliminatorias`) usa
 * `playoffStage(round)`.
 */
export function matchStage(
	phaseSlug: string,
	phaseKind: string,
	round: number,
	stageOffsets?: Record<string, number>,
): MatchStage {
	if (phaseKind !== "playoff") return null;
	if (phaseSlug === "final") return { key: "final" };
	if (phaseSlug === "previa") return { key: "previa", n: round };
	const offset = stageOffsets?.[phaseSlug];
	if (offset === undefined) {
		const stage = playoffStage(round);
		return stage ? { key: stage } : null;
	}
	// Con desplazamiento, la ronda guardada + offset es la etapa del cuadro
	// (1 = octavos ... 4 = final); antes de octavos siguen dieciseisavos y
	// treintaidosavos (0 y -1).
	const stage = LONG_STAGES[round + offset + 1];
	return stage ? { key: stage } : null;
}

/**
 * Clasificados por zona a partir de los equipos de la primera ronda de
 * playoffs (dos zonas, mitad y mitad). Devuelve null si no hay datos.
 */
export function qualifiersPerZone(
	firstRoundTeamCount: number,
	zones = 2,
): number | null {
	if (!Number.isFinite(firstRoundTeamCount) || firstRoundTeamCount <= 0)
		return null;
	return Math.floor(firstRoundTeamCount / zones);
}

/** Iniciales para el escudo generico (hasta 3 letras). */
export function initialsOf(name: string, shortCode?: string | null): string {
	if (shortCode) return shortCode.slice(0, 3).toUpperCase();
	const words = name
		.replace(/\([^)]*\)/g, "")
		.split(/\s+/)
		.filter((w) => w.length > 2);
	const letters = (words.length ? words : [name]).map((w) => w[0]);
	return letters.join("").slice(0, 3).toUpperCase();
}
