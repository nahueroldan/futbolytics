import { describe, expect, it } from "vitest";
import {
	type BracketMatch,
	buildBracket,
	decideAdvance,
	penaltyWinner,
	tieAggregate,
} from "@/lib/analytics/bracket";
import { APERTURA } from "../../fixtures/playoffs-2026";

function mk(over: Partial<BracketMatch> = {}): BracketMatch {
	return {
		id: "x",
		round: 1,
		date: "2026-05-09T20:00:00.000Z",
		status: "finished",
		homeId: "A",
		awayId: "B",
		homeScore: 1,
		awayScore: 1,
		...over,
	};
}

describe("decideAdvance con penales (partido unico)", () => {
	it("empate con tanda: avanza el ganador de la tanda, sin mirar la ronda siguiente", () => {
		expect(
			decideAdvance(mk({ homePenalties: 3, awayPenalties: 4 }), new Set(["A"])),
		).toEqual({ teamId: "B", basis: "penalties" });
		expect(
			decideAdvance(mk({ homePenalties: 5, awayPenalties: 4 }), new Set()),
		).toEqual({ teamId: "A", basis: "penalties" });
	});

	it("con goles distintos los penales no cuentan", () => {
		expect(
			decideAdvance(
				mk({
					homeScore: 2,
					awayScore: 1,
					homePenalties: 0,
					awayPenalties: 5,
				}),
				new Set(),
			),
		).toEqual({ teamId: "A", basis: "score" });
	});

	it("penales null o iguales: cae a aparicion", () => {
		expect(
			decideAdvance(
				mk({ homePenalties: null, awayPenalties: null }),
				new Set(["B"]),
			),
		).toEqual({ teamId: "B", basis: "appearance" });
		expect(
			decideAdvance(mk({ homePenalties: 3, awayPenalties: 3 }), new Set())
				.basis,
		).toBe("unconfirmed");
	});

	it("penaltyWinner", () => {
		expect(penaltyWinner(mk())).toBeNull();
		expect(penaltyWinner(mk({ homePenalties: 4, awayPenalties: 2 }))).toBe("A");
	});
});

describe("ida y vuelta", () => {
	const ida = (hs: number | null, as: number | null) =>
		mk({
			id: "ida",
			leg: 1,
			tieKey: "t",
			date: "2026-05-01T20:00:00.000Z",
			homeScore: hs,
			awayScore: as,
			status: hs === null ? "scheduled" : "finished",
		});
	// Vuelta con localia invertida: B local, A visitante.
	const vuelta = (hs: number | null, as: number | null, over = {}) =>
		mk({
			id: "vuelta",
			leg: 2,
			tieKey: "t",
			date: "2026-05-08T20:00:00.000Z",
			homeId: "B",
			awayId: "A",
			homeScore: hs,
			awayScore: as,
			status: hs === null ? "scheduled" : "finished",
			...over,
		});

	it("global: suma ambas piernas por equipo", () => {
		expect(tieAggregate([ida(2, 0), vuelta(1, 1)])).toEqual({ A: 3, B: 1 });
		expect(tieAggregate([ida(2, 0), vuelta(null, null)])).toBeNull();
		expect(tieAggregate([ida(2, 0)])).toBeNull();
	});

	it("avanza el de mayor global aunque pierda la vuelta", () => {
		const legs = [ida(3, 0), vuelta(2, 0)]; // A: 3, B: 2
		expect(decideAdvance(legs[1], new Set(), legs)).toEqual({
			teamId: "A",
			basis: "aggregate",
		});
	});

	it("no aplica gol de visitante: global igual sin penales no se resuelve", () => {
		// A gana 1-0 de local, B gana 2-1 en su casa: global 2-2, B hizo mas de visitante.
		const legs = [ida(1, 0), vuelta(2, 1)];
		expect(decideAdvance(legs[1], new Set(), legs)).toEqual({
			teamId: null,
			basis: "unconfirmed",
		});
	});

	it("global igual: define la tanda de la vuelta (mapeada a los equipos)", () => {
		const legs = [
			ida(1, 0),
			vuelta(2, 1, { homePenalties: 4, awayPenalties: 5 }),
		];
		// En la vuelta A es visitante: 5 penales de A.
		expect(decideAdvance(legs[1], new Set(), legs)).toEqual({
			teamId: "A",
			basis: "penalties",
		});
	});

	it("cruce a medias: sin avance", () => {
		expect(decideAdvance(ida(2, 0), new Set(["A"]), [ida(2, 0)])).toEqual({
			teamId: null,
			basis: "none",
		});
		const legs = [ida(2, 0), vuelta(null, null)];
		expect(decideAdvance(legs[1], new Set(), legs).basis).toBe("none");
	});

	it("buildBracket agrupa las piernas en un nodo con global y la ultima pierna", () => {
		const finals = [
			mk({ id: "f1", round: 4, leg: 1, tieKey: "f", homeId: "X", awayId: "Y" }),
			mk({
				id: "f2",
				round: 4,
				leg: 2,
				tieKey: "f",
				date: "2026-05-20T20:00:00.000Z",
				homeId: "Y",
				awayId: "X",
				homeScore: 0,
				awayScore: 2,
			}),
		];
		const b = buildBracket([...APERTURA.filter((m) => m.round < 4), ...finals]);
		const node = b.rounds[3].nodes[0];
		expect(b.rounds[3].nodes).toHaveLength(1);
		expect(node.match?.id).toBe("f2");
		expect(node.tie?.legs.map((m) => m.id)).toEqual(["f1", "f2"]);
		expect(node.tie?.aggregate).toEqual({ X: 3, Y: 1 });
		expect(node.advance).toEqual({ teamId: "X", basis: "aggregate" });
	});

	it("sin tieKey (LPF, partido unico) los nodos no llevan `tie`", () => {
		const b = buildBracket(APERTURA);
		expect(b.rounds.every((r) => r.nodes.every((n) => !("tie" in n)))).toBe(
			true,
		);
	});
});
