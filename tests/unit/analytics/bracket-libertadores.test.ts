import { describe, expect, it } from "vitest";
import { type BracketMatch, buildBracket } from "@/lib/analytics/bracket";
import { cupBracketRound } from "@/lib/data/tournaments";
import { CONMEBOL_LIBERTADORES } from "../../../scripts/pipeline/profiles";
import { normalizeScoreboard } from "../../../scripts/pipeline/sources/espn";
import { espnScoreboardSchema } from "../../../scripts/pipeline/sources/espn.schema";
import { loadFixture } from "../pipeline/helpers";

/**
 * Llaves de la Copa Libertadores 2026 armadas con la captura REAL de ESPN (155
 * partidos): octavos, cuartos y semifinales de ida y vuelta (con penales) y la
 * final como fase propia, llevada a la ronda 4 del cuadro como hace
 * `getCupKnockoutMatches`.
 */
function knockoutMatches(): BracketMatch[] {
	const fixtures = normalizeScoreboard(
		espnScoreboardSchema.parse(
			loadFixture("espn-libertadores-scoreboard-2026.json"),
		),
		[],
		CONMEBOL_LIBERTADORES,
	);
	return fixtures
		.filter((f) => f.phaseHint === "eliminatorias" || f.phaseHint === "final")
		.map((f) => ({
			id: f.externalId,
			date: f.kickoffUtc,
			status: f.status,
			homeId: f.homeTeamExtId,
			awayId: f.awayTeamExtId,
			homeScore: f.homeScore,
			awayScore: f.awayScore,
			homePenalties: f.homePenalties ?? null,
			awayPenalties: f.awayPenalties ?? null,
			leg: f.leg ?? null,
			tieKey: f.tieKey ?? null,
			round: cupBracketRound(f.phaseHint as string, f.round),
		}));
}

describe("cupBracketRound", () => {
	it("la final (fase propia) es la ronda 4; el resto conserva su ronda", () => {
		expect(cupBracketRound("final", 1)).toBe(4);
		expect(cupBracketRound("eliminatorias", 1)).toBe(1);
		expect(cupBracketRound("eliminatorias", 3)).toBe(3);
	});
});

describe("buildBracket con la edicion 2026 de la Libertadores", () => {
	const matches = knockoutMatches();
	const bracket = buildBracket(matches);

	it("tiene 28 partidos de eliminatorias y la final", () => {
		expect(matches).toHaveLength(29);
	});

	it("arma 4 rondas de 8, 4, 2 y 1 cruces", () => {
		expect(bracket.rounds.map((r) => r.nodes.length)).toEqual([8, 4, 2, 1]);
		expect(bracket.rounds.map((r) => r.stage)).toEqual([
			"octavos",
			"cuartos",
			"semifinal",
			"final",
		]);
	});

	it("los cruces de ida y vuelta agrupan sus piernas y calculan el global", () => {
		for (const round of bracket.rounds.slice(0, 3))
			for (const n of round.nodes) {
				expect(n.tie?.legs).toHaveLength(2);
				expect(n.tie?.aggregate).not.toBeNull();
				// El nodo muestra la vuelta.
				expect(n.match?.leg).toBe(2);
			}
		// La final es un partido unico: sin piernas.
		expect(bracket.rounds[3].nodes[0].tie).toBeUndefined();
	});

	it("todos los cruces quedan resueltos: por global o por penales (nunca sin confirmar)", () => {
		const bases = bracket.rounds.flatMap((r) =>
			r.nodes.map((n) => n.advance.basis),
		);
		expect(bases).toHaveLength(15);
		expect(
			bases.every(
				(b) => b === "aggregate" || b === "penalties" || b === "score",
			),
		).toBe(true);
		expect(bases).toContain("penalties");
	});

	it("el ganador de cada cruce es un participante del cruce de la ronda siguiente", () => {
		for (let k = 0; k < 3; k++) {
			const next = new Set(
				bracket.rounds[k + 1].nodes.flatMap((n) =>
					n.match ? [n.match.homeId, n.match.awayId] : [],
				),
			);
			for (const n of bracket.rounds[k].nodes)
				expect(next.has(n.advance.teamId as string)).toBe(true);
		}
	});

	it("la final define al campeon (Palmeiras, 1 a 0)", () => {
		const final = bracket.rounds[3].nodes[0];
		expect(final.advance.basis).toBe("score");
		expect(final.match?.homeScore).toBe(1);
		expect(final.match?.awayScore).toBe(0);
		expect(final.advance.teamId).toBe(final.match?.homeId);
	});
});
