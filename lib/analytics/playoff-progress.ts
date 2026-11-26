/**
 * Playoffs en curso para la home: ronda actual y progreso de rondas, derivados
 * del cuadro (`buildBracket`). Puro: no toca la base. No duplica la logica de
 * avance: los nodos ya traen `advance` (`decideAdvance`).
 */
import type { Bracket, BracketMatch, BracketNode } from "./bracket";
import { isPlayed, type PlayoffStage } from "./matches";

export type RoundState = "done" | "current" | "upcoming";

export interface ProgressRound {
	round: number;
	stage: PlayoffStage;
	state: RoundState;
}

export interface PlayoffProgress<M extends BracketMatch = BracketMatch> {
	current: ProgressRound;
	rounds: ProgressRound[];
	/** Cruces de la ronda actual (incluye los a confirmar, con `match: null`). */
	nodes: BracketNode<M>[];
}

/**
 * `null` si no hay playoffs en curso: sin partidos cargados, o la final ya se
 * jugo. Ronda actual = la primera con algun partido cargado sin jugar; si todos
 * los cargados estan jugados, la ultima ronda con partidos.
 */
export function playoffProgress<M extends BracketMatch>(
	bracket: Bracket<M>,
): PlayoffProgress<M> | null {
	const rounds = bracket.rounds;
	if (rounds.length === 0) return null;
	const loaded = (r: Bracket<M>["rounds"][number]) =>
		r.nodes.some((n) => n.match !== null);
	if (!rounds.some(loaded)) return null;

	const last = rounds[rounds.length - 1];
	const finalNode = last.nodes[0];
	if (finalNode?.match && isPlayed(finalNode.match)) return null;

	const complete = (r: Bracket<M>["rounds"][number]) =>
		r.nodes.every((n) => n.match !== null && isPlayed(n.match));
	let idx = rounds.findIndex((r) =>
		r.nodes.some((n) => n.match !== null && !isPlayed(n.match)),
	);
	if (idx === -1) {
		idx = rounds.map(loaded).lastIndexOf(true);
	}
	const out: ProgressRound[] = rounds.map((r, i) => ({
		round: r.round,
		stage: r.stage,
		state: i === idx ? "current" : i < idx && complete(r) ? "done" : "upcoming",
	}));
	// Una ronda anterior incompleta (cruce sin cargar) no se marca como hecha.
	return { current: out[idx], rounds: out, nodes: rounds[idx].nodes };
}
