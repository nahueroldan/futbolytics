/**
 * Cuadro de eliminatorias (octavos a final) armado solo con los partidos
 * cargados. Funciones puras: no tocan la base ni inventan participantes.
 *
 * La base no guarda penales. Un cruce terminado en empate se resolvio por
 * penales, pero no sabemos la tanda: quien avanza se deduce por aparicion en la
 * ronda siguiente.
 */
import { isPlayed, type MatchLite, type PlayoffStage } from "./matches";

export type BracketMatch = MatchLite & { round: number };

/** Cruces esperados por ronda: octavos, cuartos, semifinal, final. */
export const ROUND_SIZES = [8, 4, 2, 1] as const;

const STAGES: PlayoffStage[] = ["octavos", "cuartos", "semifinal", "final"];

/**
 * Como se definio quien avanza:
 * - score: mas goles.
 * - appearance: empate; avanzo el equipo que aparece en la ronda siguiente.
 * - unconfirmed: cruce terminado en empate sin forma de saber quien avanzo.
 * - none: el cruce todavia no termino.
 */
export type AdvanceBasis = "score" | "appearance" | "unconfirmed" | "none";

export interface Advance {
	teamId: string | null;
	basis: AdvanceBasis;
}

/**
 * Quien avanza de un cruce. `nextRoundTeamIds` son los equipos presentes en los
 * partidos cargados de la ronda siguiente (vacio si no hay o es la final).
 */
export function decideAdvance(
	match: BracketMatch,
	nextRoundTeamIds: ReadonlySet<string>,
): Advance {
	if (!isPlayed(match)) return { teamId: null, basis: "none" };
	const hs = match.homeScore as number;
	const as = match.awayScore as number;
	if (hs !== as) {
		return {
			teamId: hs > as ? match.homeId : match.awayId,
			basis: "score",
		};
	}
	const homeNext = nextRoundTeamIds.has(match.homeId);
	const awayNext = nextRoundTeamIds.has(match.awayId);
	if (homeNext !== awayNext) {
		return {
			teamId: homeNext ? match.homeId : match.awayId,
			basis: "appearance",
		};
	}
	return { teamId: null, basis: "unconfirmed" };
}

export interface BracketNode<M extends BracketMatch = BracketMatch> {
	key: string;
	round: number;
	/** Posicion vertical dentro de la ronda (0 = arriba). */
	index: number;
	/** null = cruce a confirmar: no hay partido cargado. */
	match: M | null;
	advance: Advance;
	/**
	 * Conector cierto hacia el cruce de la ronda siguiente: "top" o "bottom"
	 * segun su lugar en el par. null = sin conector.
	 */
	feeds: "top" | "bottom" | null;
	/** El cruce recibe un par de cruces de la ronda anterior conectado con certeza. */
	hasSources: boolean;
}

export interface BracketRound<M extends BracketMatch = BracketMatch> {
	round: number;
	stage: PlayoffStage;
	nodes: BracketNode<M>[];
}

export interface Bracket<M extends BracketMatch = BracketMatch> {
	rounds: BracketRound<M>[];
}

function byDate(a: BracketMatch, b: BracketMatch): number {
	if (a.date !== b.date) return a.date < b.date ? -1 : 1;
	return a.homeId < b.homeId ? -1 : a.homeId > b.homeId ? 1 : 0;
}

interface Work<M extends BracketMatch> {
	match: M | null;
	/** Posicion cronologica dentro de la ronda (placeholders al final). */
	chrono: number;
	sources: Work<M>[];
	parent: Work<M> | null;
	index: number;
}

/** Arma el cuadro. Sin partidos de playoff devuelve `rounds: []`. */
export function buildBracket<M extends BracketMatch>(matches: M[]): Bracket<M> {
	const byRound = ROUND_SIZES.map((_, i) =>
		matches.filter((m) => m.round === i + 1).sort(byDate),
	);
	if (byRound.every((r) => r.length === 0)) return { rounds: [] };

	// Un nodo por cruce cargado, mas cruces a confirmar hasta el tamano esperado.
	const work: Work<M>[][] = byRound.map((ms, k) => {
		const size = Math.max(ROUND_SIZES[k], ms.length);
		return Array.from({ length: size }, (_, i) => ({
			match: ms[i] ?? null,
			chrono: i,
			sources: [],
			parent: null,
			index: i,
		}));
	});

	// Conexiones: un cruce de la ronda siguiente contiene a los avanzadores de dos
	// cruces de la anterior, asi que cada equipo lo ubica en su cruce previo.
	for (let k = 0; k < work.length - 1; k++) {
		const children = work[k];
		const parents = work[k + 1];
		const regular =
			children.length === ROUND_SIZES[k] &&
			parents.length === ROUND_SIZES[k + 1];
		if (!regular) continue;

		const childOfTeam = new Map<string, Work<M>>();
		for (const c of children) {
			if (!c.match) continue;
			childOfTeam.set(c.match.homeId, c);
			childOfTeam.set(c.match.awayId, c);
		}
		for (const p of parents) {
			if (!p.match) continue;
			for (const team of [p.match.homeId, p.match.awayId]) {
				const c = childOfTeam.get(team);
				if (c && !c.parent && !p.sources.includes(c)) {
					c.parent = p;
					p.sources.push(c);
				}
			}
		}

		// Los que quedan sin ubicar se asignan por exclusion solo si es univoco.
		const loose = children.filter((c) => !c.parent);
		const partial = parents.filter((p) => p.sources.length === 1);
		const empty = parents.filter((p) => p.sources.length === 0 && !p.match);
		const unplaced = parents.filter((p) => p.sources.length === 0 && p.match);
		if (unplaced.length === 0) {
			if (partial.length === 1 && empty.length === 0 && loose.length === 1) {
				loose[0].parent = partial[0];
				partial[0].sources.push(loose[0]);
			} else if (
				partial.length === 0 &&
				empty.length === 1 &&
				loose.length === 2
			) {
				for (const c of loose) {
					c.parent = empty[0];
					empty[0].sources.push(c);
				}
			}
		}
	}

	// Orden: de la ultima ronda hacia atras, cada par conectado queda contiguo en
	// 2p y 2p+1; el resto va en orden cronologico sin conectar.
	const ordered: Work<M>[][] = [];
	ordered[work.length - 1] = [...work[work.length - 1]].sort(
		(a, b) => a.chrono - b.chrono,
	);
	ordered[work.length - 1].forEach((n, i) => {
		n.index = i;
	});
	for (let k = work.length - 2; k >= 0; k--) {
		const parents = ordered[k + 1];
		const size = work[k].length;
		const slots: (Work<M> | null)[] = Array(size).fill(null);
		const regular =
			work[k].length === ROUND_SIZES[k] &&
			parents.length === ROUND_SIZES[k + 1];
		const placed = new Set<Work<M>>();
		if (regular) {
			parents.forEach((p, pi) => {
				if (p.sources.length !== 2) return;
				const [a, b] = [...p.sources].sort((x, y) => x.chrono - y.chrono);
				slots[2 * pi] = a;
				slots[2 * pi + 1] = b;
				placed.add(a);
				placed.add(b);
			});
		}
		const rest = work[k]
			.filter((n) => !placed.has(n))
			.sort((a, b) => a.chrono - b.chrono);
		for (let i = 0; i < size; i++) {
			if (!slots[i]) slots[i] = rest.shift() as Work<M>;
		}
		ordered[k] = slots as Work<M>[];
		ordered[k].forEach((n, i) => {
			n.index = i;
		});
	}

	const rounds: BracketRound<M>[] = ordered.map((nodes, k) => {
		const next = byRound[k + 1];
		const nextTeams = new Set<string>(
			(next ?? []).flatMap((m) => [m.homeId, m.awayId]),
		);
		return {
			round: k + 1,
			stage: STAGES[k],
			nodes: nodes.map((n) => {
				const connectedParent = n.parent && n.parent.sources.length === 2;
				return {
					key: `r${k + 1}-${n.index}`,
					round: k + 1,
					index: n.index,
					match: n.match,
					advance: n.match
						? decideAdvance(n.match, nextTeams)
						: { teamId: null, basis: "none" as const },
					feeds: connectedParent
						? n.index % 2 === 0
							? "top"
							: "bottom"
						: null,
					hasSources: n.sources.length === 2,
				};
			}),
		};
	});
	return { rounds };
}
