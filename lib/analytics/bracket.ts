/**
 * Cuadro de eliminatorias (octavos a final) armado solo con los partidos
 * cargados. Funciones puras: no tocan la base ni inventan participantes.
 *
 * Quien avanza se decide, en orden, por: goles (partido unico) o global (ida y
 * vuelta, sin gol de visitante); penales cuando la base los guarda; y, para
 * cruces empatados sin tanda guardada (los partidos historicos de la Liga
 * Profesional), por aparicion en la ronda siguiente.
 *
 * Un cruce de ida y vuelta se reconoce por `tieKey` (mas `leg`): sus partidos se
 * agrupan en un solo nodo cuyo `match` es la ultima pierna y cuyo `tie` trae
 * las piernas y el global. Sin `tieKey` (Liga Profesional, partido unico) nada
 * cambia.
 */
import { isPlayed, type MatchLite, type PlayoffStage } from "./matches";

export type BracketMatch = MatchLite & { round: number };

/** Cruces esperados por ronda: octavos, cuartos, semifinal, final. */
export const ROUND_SIZES = [8, 4, 2, 1] as const;

const STAGES: PlayoffStage[] = ["octavos", "cuartos", "semifinal", "final"];

/**
 * Como se definio quien avanza:
 * - score: mas goles (partido unico).
 * - aggregate: mas goles en el global de ida y vuelta.
 * - penalties: empate (en el partido o en el global) resuelto por penales.
 * - appearance: empate; avanzo el equipo que aparece en la ronda siguiente.
 * - unconfirmed: cruce terminado en empate sin forma de saber quien avanzo.
 * - none: el cruce todavia no termino.
 */
export type AdvanceBasis =
	| "score"
	| "aggregate"
	| "penalties"
	| "appearance"
	| "unconfirmed"
	| "none";

export interface Advance {
	teamId: string | null;
	basis: AdvanceBasis;
}

/** Equipo que gano la tanda de penales del partido, o null si no hay tanda (o empata). */
export function penaltyWinner(m: BracketMatch): string | null {
	const hp = m.homePenalties;
	const ap = m.awayPenalties;
	if (hp == null || ap == null || hp === ap) return null;
	return hp > ap ? m.homeId : m.awayId;
}

/** Piernas de un cruce de ida y vuelta, de la primera a la ultima. */
function sortLegs<M extends BracketMatch>(legs: readonly M[]): M[] {
	return [...legs].sort(
		(a, b) =>
			(a.leg ?? 0) - (b.leg ?? 0) ||
			(a.date < b.date ? -1 : a.date > b.date ? 1 : 0),
	);
}

/**
 * Global de un cruce de ida y vuelta (goles por equipo, sin gol de visitante),
 * o null si alguna pierna todavia no se jugo.
 */
export function tieAggregate(
	legs: readonly BracketMatch[],
): Record<string, number> | null {
	if (legs.length < 2 || !legs.every(isPlayed)) return null;
	const total: Record<string, number> = {};
	for (const m of legs) {
		total[m.homeId] = (total[m.homeId] ?? 0) + (m.homeScore as number);
		total[m.awayId] = (total[m.awayId] ?? 0) + (m.awayScore as number);
	}
	return total;
}

/**
 * Quien avanza de un cruce. `nextRoundTeamIds` son los equipos presentes en los
 * partidos cargados de la ronda siguiente (vacio si no hay o es la final).
 * `legs` son todas las piernas cargadas de un cruce de ida y vuelta (`match` es
 * la ultima); sin `legs` el cruce es un partido unico.
 */
export function decideAdvance(
	match: BracketMatch,
	nextRoundTeamIds: ReadonlySet<string>,
	legs?: readonly BracketMatch[],
): Advance {
	if (legs && match.leg != null) {
		const total = tieAggregate(legs);
		if (total) {
			const h = total[match.homeId] ?? 0;
			const a = total[match.awayId] ?? 0;
			if (h !== a)
				return {
					teamId: h > a ? match.homeId : match.awayId,
					basis: "aggregate",
				};
			const pens = penaltyWinner(match);
			if (pens) return { teamId: pens, basis: "penalties" };
			return byAppearance(match, nextRoundTeamIds);
		}
		// Falta cargar alguna pierna. Si la que hay es la vuelta y esta jugada, el
		// resto se deduce por aparicion; si no, el cruce no termino.
		if (!(match.leg === 2 && isPlayed(match)))
			return { teamId: null, basis: "none" };
		return byAppearance(match, nextRoundTeamIds);
	}
	if (!isPlayed(match)) return { teamId: null, basis: "none" };
	const hs = match.homeScore as number;
	const as = match.awayScore as number;
	if (hs !== as) {
		return {
			teamId: hs > as ? match.homeId : match.awayId,
			basis: "score",
		};
	}
	const pens = penaltyWinner(match);
	if (pens) return { teamId: pens, basis: "penalties" };
	return byAppearance(match, nextRoundTeamIds);
}

function byAppearance(
	match: BracketMatch,
	nextRoundTeamIds: ReadonlySet<string>,
): Advance {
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
	/**
	 * Solo en cruces de ida y vuelta: las piernas cargadas (la ultima es `match`)
	 * y el global por equipo (null hasta que se jueguen todas).
	 */
	tie?: { legs: M[]; aggregate: Record<string, number> | null };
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

/** Un cruce de la ronda: un partido, o varias piernas agrupadas por `tieKey`. */
interface Entry<M extends BracketMatch> {
	/** Partido que representa al cruce (la ultima pierna). */
	match: M;
	legs: M[] | null;
	/** Fecha para ordenar: la de la primera pierna. */
	date: string;
}

function toEntries<M extends BracketMatch>(matches: M[]): Entry<M>[] {
	const ties = new Map<string, M[]>();
	const entries: Entry<M>[] = [];
	for (const m of matches) {
		if (m.tieKey) ties.set(m.tieKey, [...(ties.get(m.tieKey) ?? []), m]);
		else entries.push({ match: m, legs: null, date: m.date });
	}
	for (const group of ties.values()) {
		const legs = sortLegs(group);
		entries.push({ match: legs[legs.length - 1], legs, date: legs[0].date });
	}
	return entries.sort((a, b) =>
		byDate({ ...a.match, date: a.date }, { ...b.match, date: b.date }),
	);
}

interface Work<M extends BracketMatch> {
	match: M | null;
	legs: M[] | null;
	/** Posicion cronologica dentro de la ronda (placeholders al final). */
	chrono: number;
	sources: Work<M>[];
	parent: Work<M> | null;
	index: number;
}

/** Arma el cuadro. Sin partidos de playoff devuelve `rounds: []`. */
export function buildBracket<M extends BracketMatch>(matches: M[]): Bracket<M> {
	const byRound = ROUND_SIZES.map((_, i) =>
		toEntries(matches.filter((m) => m.round === i + 1)),
	);
	if (byRound.every((r) => r.length === 0)) return { rounds: [] };

	// Un nodo por cruce cargado, mas cruces a confirmar hasta el tamano esperado.
	const work: Work<M>[][] = byRound.map((ms, k) => {
		const size = Math.max(ROUND_SIZES[k], ms.length);
		return Array.from({ length: size }, (_, i) => ({
			match: ms[i]?.match ?? null,
			legs: ms[i]?.legs ?? null,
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
			(next ?? []).flatMap((e) => [e.match.homeId, e.match.awayId]),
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
						? decideAdvance(n.match, nextTeams, n.legs ?? undefined)
						: { teamId: null, basis: "none" as const },
					feeds: connectedParent
						? n.index % 2 === 0
							? "top"
							: "bottom"
						: null,
					hasSources: n.sources.length === 2,
					...(n.legs
						? { tie: { legs: n.legs, aggregate: tieAggregate(n.legs) } }
						: {}),
				};
			}),
		};
	});
	return { rounds };
}

/**
 * Quita las rondas iniciales sin ningun partido cargado (p. ej. una final unica:
 * Supercopa, Trofeo de Campeones), para no dibujar octavos y cuartos vacios. Si
 * ninguna ronda tiene partidos devuelve el cuadro tal cual. La primera ronda que
 * queda ya no tiene cruces anteriores, asi que pierde `hasSources`.
 */
export function trimEmptyLeadingRounds<M extends BracketMatch>(
	bracket: Bracket<M>,
): Bracket<M> {
	const first = bracket.rounds.findIndex((r) =>
		r.nodes.some((n) => n.match !== null),
	);
	if (first <= 0) return bracket;
	const [head, ...rest] = bracket.rounds.slice(first);
	return {
		rounds: [
			{ ...head, nodes: head.nodes.map((n) => ({ ...n, hasSources: false })) },
			...rest,
		],
	};
}
