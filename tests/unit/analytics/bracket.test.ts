import { describe, expect, it } from "vitest";
import {
	type BracketMatch,
	buildBracket,
	decideAdvance,
} from "@/lib/analytics/bracket";
import { APERTURA, CLAUSURA } from "../../fixtures/playoffs-2026";

function mk(
	hs: number | null,
	as: number | null,
	status: BracketMatch["status"] = "finished",
): BracketMatch {
	return {
		id: "x",
		round: 1,
		date: "2026-05-09T20:00:00.000Z",
		status,
		homeId: "A",
		awayId: "B",
		homeScore: hs,
		awayScore: as,
	};
}

const teams = (b: ReturnType<typeof buildBracket>, round: number) =>
	b.rounds[round - 1].nodes.map((n) =>
		n.match ? `${n.match.homeId}-${n.match.awayId}` : "TBC",
	);

describe("decideAdvance", () => {
	it("avanza el que tiene mas goles", () => {
		expect(decideAdvance(mk(2, 1), new Set())).toEqual({
			teamId: "A",
			basis: "score",
		});
		expect(decideAdvance(mk(0, 1), new Set())).toEqual({
			teamId: "B",
			basis: "score",
		});
	});

	it("empate: avanza el equipo que aparece en la ronda siguiente", () => {
		expect(decideAdvance(mk(1, 1), new Set(["B", "Z"]))).toEqual({
			teamId: "B",
			basis: "appearance",
		});
	});

	it("empate con ronda siguiente incompleta o vacia: avance sin confirmar", () => {
		expect(decideAdvance(mk(1, 1), new Set(["Z"]))).toEqual({
			teamId: null,
			basis: "unconfirmed",
		});
		expect(decideAdvance(mk(1, 1), new Set()).basis).toBe("unconfirmed");
		expect(decideAdvance(mk(1, 1), new Set(["A", "B"])).basis).toBe(
			"unconfirmed",
		);
	});

	it("cruce sin terminar: sin avance", () => {
		expect(decideAdvance(mk(null, null, "scheduled"), new Set(["A"]))).toEqual({
			teamId: null,
			basis: "none",
		});
	});
});

describe("buildBracket", () => {
	it("sin partidos no hay cuadro", () => {
		expect(buildBracket([]).rounds).toEqual([]);
	});

	it("apertura completa: 8+4+2+1 conectados y con avanzadores", () => {
		const b = buildBracket(APERTURA);
		expect(b.rounds.map((r) => r.nodes.length)).toEqual([8, 4, 2, 1]);
		expect(b.rounds.map((r) => r.stage)).toEqual([
			"octavos",
			"cuartos",
			"semifinal",
			"final",
		]);
		// Cada par de octavos queda contiguo y alineado con su cuarto.
		expect(teams(b, 1)).toEqual([
			"RosarioCentral-Independiente",
			"Estudiantes-Racing",
			"River-SanLorenzo",
			"Velez-GimnasiaLP",
			"Talleres-Belgrano",
			"Rivadavia-Union",
			"Boca-Huracan",
			"Argentinos-Lanus",
		]);
		expect(teams(b, 2)).toEqual([
			"RosarioCentral-Racing",
			"River-GimnasiaLP",
			"Belgrano-Union",
			"Argentinos-Huracan",
		]);
		expect(teams(b, 3)).toEqual([
			"River-RosarioCentral",
			"Argentinos-Belgrano",
		]);
		expect(teams(b, 4)).toEqual(["River-Belgrano"]);
		expect(b.rounds.every((r) => r.nodes.every((n) => n.match))).toBe(true);

		const adv = (r: number) => b.rounds[r - 1].nodes.map((n) => n.advance);
		// River 2-2 San Lorenzo: avanza River por aparicion.
		expect(adv(1)[2]).toEqual({ teamId: "River", basis: "appearance" });
		// Argentinos 1-1 Belgrano en semifinal: avanza Belgrano (esta en la final).
		expect(adv(3)[1]).toEqual({ teamId: "Belgrano", basis: "appearance" });
		expect(adv(3)[0]).toEqual({ teamId: "River", basis: "score" });
		// Final por goles.
		expect(adv(4)[0]).toEqual({ teamId: "Belgrano", basis: "score" });

		// Conectores: todos salvo la final alimentan, todos salvo octavos reciben.
		expect(b.rounds[0].nodes.map((n) => n.feeds)).toEqual([
			"top",
			"bottom",
			"top",
			"bottom",
			"top",
			"bottom",
			"top",
			"bottom",
		]);
		expect(b.rounds[3].nodes[0].feeds).toBeNull();
		expect(b.rounds[0].nodes.every((n) => !n.hasSources)).toBe(true);
		expect(b.rounds[1].nodes.every((n) => n.hasSources)).toBe(true);
		expect(b.rounds[3].nodes[0].hasSources).toBe(true);
	});

	it("clausura: octavos con empate deducido, cuartos incompletos y por confirmar", () => {
		const b = buildBracket(CLAUSURA);
		expect(b.rounds.map((r) => r.nodes.length)).toEqual([8, 4, 2, 1]);

		const r1 = b.rounds[0].nodes;
		const adv = (home: string) =>
			r1.find((n) => n.match?.homeId === home)?.advance;
		expect(adv("Defensa")).toEqual({ teamId: "Barracas", basis: "score" });
		expect(adv("Argentinos")).toEqual({
			teamId: "Independiente",
			basis: "score",
		});
		expect(adv("RosarioCentral")?.teamId).toBe("RosarioCentral");
		expect(adv("River")?.teamId).toBe("River");
		expect(adv("Instituto")?.teamId).toBe("Instituto");
		expect(adv("GimnasiaLP")?.teamId).toBe("GimnasiaLP");
		// Velez 2-2 Belgrano: Velez esta en los cuartos cargados.
		expect(adv("Velez")).toEqual({ teamId: "Velez", basis: "appearance" });
		// Boca-Rivadavia sin jugar.
		expect(adv("Boca")).toEqual({ teamId: null, basis: "none" });

		// Cuartos: 3 cargados y 1 a confirmar, en orden cronologico estable.
		const r2 = teams(b, 2);
		expect(r2.filter((t) => t === "TBC")).toHaveLength(1);
		expect(r2[3]).toBe("TBC");

		// Los octavos que alimentan cuartos cargados quedan en pares contiguos.
		const pairs = teams(b, 1).reduce<string[][]>((acc, t, i) => {
			if (i % 2 === 0) acc.push([t]);
			else acc[acc.length - 1].push(t);
			return acc;
		}, []);
		const key = (s: string) => s.split("-")[0];
		const qf = (home: string) =>
			pairs.findIndex((p) => p.some((t) => key(t) === home));
		expect(qf("Instituto")).toBe(qf("River"));
		expect(qf("RosarioCentral")).toBe(qf("Defensa"));
		expect(qf("Velez")).toBe(qf("Argentinos"));
		// Los dos restantes se ubican por exclusion en el cuarto a confirmar.
		expect(qf("Boca")).toBe(3);
		expect(qf("GimnasiaLP")).toBe(3);
		expect(b.rounds[0].nodes.every((n) => n.feeds !== null)).toBe(true);
		expect(b.rounds[1].nodes[3].hasSources).toBe(true);

		// Semifinal y final a confirmar, sin conectores dudosos entre cuartos y semis.
		expect(teams(b, 3)).toEqual(["TBC", "TBC"]);
		expect(teams(b, 4)).toEqual(["TBC"]);
		expect(b.rounds[1].nodes.every((n) => n.feeds === null)).toBe(true);
		expect(b.rounds[2].nodes.every((n) => !n.hasSources)).toBe(true);
	});

	it("ronda siguiente incompleta: el empate queda por confirmar", () => {
		const r1: BracketMatch[] = [
			{ ...mk(1, 1), id: "a", homeId: "A", awayId: "B" },
			{ ...mk(2, 0), id: "b", homeId: "C", awayId: "D" },
		];
		const b = buildBracket(r1);
		expect(
			b.rounds[0].nodes.filter((n) => n.match).map((n) => n.advance.basis),
		).toEqual(["unconfirmed", "score"]);
		expect(b.rounds[0].nodes.every((n) => n.feeds === null)).toBe(true);
	});

	it("ambiguo: sin cuartos cargados no se inventan conexiones y queda cronologico", () => {
		const ms = ["A", "C", "E", "G", "I", "K", "M", "O"].map(
			(h, i): BracketMatch => ({
				...mk(1, 0),
				id: `m${i}`,
				homeId: h,
				awayId: `${h}2`,
				date: `2026-05-0${i + 1}T20:00:00.000Z`,
			}),
		);
		const b = buildBracket(ms);
		expect(b.rounds[0].nodes.map((n) => n.match?.homeId)).toEqual([
			"A",
			"C",
			"E",
			"G",
			"I",
			"K",
			"M",
			"O",
		]);
		expect(b.rounds[0].nodes.every((n) => n.feeds === null)).toBe(true);
		expect(b.rounds[1].nodes.every((n) => n.match === null)).toBe(true);
	});
});
