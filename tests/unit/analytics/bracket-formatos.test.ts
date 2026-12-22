import { describe, expect, it } from "vitest";
import { type BracketMatch, buildBracket } from "@/lib/analytics/bracket";
import { matchStage } from "@/lib/analytics/matches";
import { cupBracketRound } from "@/lib/data/tournaments";

function m(
	id: string,
	round: number,
	home: string,
	away: string,
	hs: number,
	as: number,
): BracketMatch {
	return {
		id,
		round,
		date: `2026-0${round}-0${id.length}T20:00:00Z`,
		status: "finished",
		homeId: home,
		awayId: away,
		homeScore: hs,
		awayScore: as,
	};
}

describe("cupBracketRound con stageOffsets", () => {
	it("sin offsets conserva el comportamiento de las copas actuales", () => {
		expect(cupBracketRound("final", 1)).toBe(4);
		expect(cupBracketRound("eliminatorias", 2)).toBe(2);
	});
	it("con offsets suma el desplazamiento de la fase (0 si no figura)", () => {
		expect(cupBracketRound("final", 1, { final: 3 })).toBe(4);
		expect(cupBracketRound("copa", 6, { copa: -2 })).toBe(4);
		expect(cupBracketRound("copa", 1, { copa: -2 })).toBe(-1);
		expect(cupBracketRound("otra", 2, { copa: -2 })).toBe(2);
	});
});

describe("matchStage con stageOffsets", () => {
	it("sin offsets no cambia (octavos = ronda 1)", () => {
		expect(matchStage("eliminatorias", "playoff", 1)).toEqual({
			key: "octavos",
		});
	});
	it("Copa Argentina: 6 rondas guardadas, offset -2 => 32avos a final", () => {
		const off = { copa: -2 };
		const keys = [1, 2, 3, 4, 5, 6].map(
			(r) => matchStage("copa", "playoff", r, off)?.key,
		);
		expect(keys).toEqual([
			"treintaidosavos",
			"dieciseisavos",
			"octavos",
			"cuartos",
			"semifinal",
			"final",
		]);
		expect(matchStage("copa", "playoff", 7, off)).toBeNull();
	});
	it("las fases de zonas siguen sin etapa y `final` sigue siendo final", () => {
		expect(matchStage("zona", "regular", 3, { zona: 2 })).toBeNull();
		expect(matchStage("final", "playoff", 1, { copa: -2 })).toEqual({
			key: "final",
		});
	});
});

describe("buildBracket con otros formatos", () => {
	it("Supercopa/Trofeo: una sola final en la ronda 4", () => {
		const b = buildBracket([
			m("f1", cupBracketRound("final", 1, { final: 3 }), "a", "b", 2, 1),
		]);
		const finalRound = b.rounds.find((r) => r.round === 4);
		expect(finalRound?.stage).toBe("final");
		expect(finalRound?.nodes).toHaveLength(1);
		expect(finalRound?.nodes[0].advance).toEqual({
			teamId: "a",
			basis: "score",
		});
		// Rondas anteriores sin partidos: solo cruces a confirmar.
		for (const r of b.rounds.filter((x) => x.round < 4))
			expect(r.nodes.every((n) => n.match === null)).toBe(true);
	});

	it("Copa Argentina: 6 rondas guardadas; el cuadro muestra de octavos a la final", () => {
		const off = { copa: -2 };
		const raw: BracketMatch[] = [
			// 32avos y 16avos (rondas 1 y 2): quedan fuera del cuadro.
			m("t1", 1, "x1", "x2", 1, 0),
			m("d1", 2, "x1", "x3", 1, 0),
			// octavos (3): 8 cruces
			...[0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
				m(`o${i}`, 3, `e${2 * i}`, `e${2 * i + 1}`, 1, 0),
			),
			// cuartos (4), semis (5), final (6)
			m("c0", 4, "e0", "e2", 1, 0),
			m("c1", 4, "e4", "e6", 0, 1),
			m("c2", 4, "e8", "e10", 2, 0),
			m("c3", 4, "e12", "e14", 3, 1),
			m("s0", 5, "e0", "e6", 1, 0),
			m("s1", 5, "e8", "e12", 1, 2),
			m("f", 6, "e0", "e12", 2, 0),
		];
		const matches = raw.map((x) => ({
			...x,
			round: cupBracketRound("copa", x.round, off),
		}));
		const b = buildBracket(matches);
		expect(b.rounds.map((r) => r.stage)).toEqual([
			"octavos",
			"cuartos",
			"semifinal",
			"final",
		]);
		expect(b.rounds.map((r) => r.nodes.length)).toEqual([8, 4, 2, 1]);
		expect(b.rounds[3].nodes[0].advance.teamId).toBe("e0");
		// Los partidos de 32avos y 16avos (rondas <= 0) no entran al cuadro.
		const ids = b.rounds.flatMap((r) => r.nodes.map((n) => n.match?.id));
		expect(ids).not.toContain("t1");
		expect(ids).not.toContain("d1");
	});
});
