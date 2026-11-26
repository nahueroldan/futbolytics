import { describe, expect, it } from "vitest";
import { type BracketMatch, buildBracket } from "@/lib/analytics/bracket";
import { playoffProgress } from "@/lib/analytics/playoff-progress";

let n = 0;
function m(
	round: number,
	home: string,
	away: string,
	score?: [number, number],
): BracketMatch {
	n++;
	return {
		id: `m${n}`,
		date: `2026-11-${String(10 + n).padStart(2, "0")}T20:00:00.000Z`,
		status: score ? "finished" : "scheduled",
		homeId: home,
		awayId: away,
		homeScore: score ? score[0] : null,
		awayScore: score ? score[1] : null,
		round,
	};
}

const octavos = () =>
	Array.from({ length: 8 }, (_, i) => m(1, `h${i}`, `a${i}`, [2, 0]));

describe("playoffProgress", () => {
	it("sin partidos de playoffs: null", () => {
		expect(playoffProgress(buildBracket([]))).toBeNull();
	});

	it("octavos jugados y cuartos a medias: la ronda actual es cuartos", () => {
		const ms = [
			...octavos(),
			m(2, "h0", "h1", [1, 0]),
			m(2, "h2", "h3"),
			m(2, "h4", "h5"),
			m(2, "h6", "h7"),
		];
		const p = playoffProgress(buildBracket(ms));
		expect(p?.current).toMatchObject({ stage: "cuartos", state: "current" });
		expect(p?.rounds.map((r) => r.state)).toEqual([
			"done",
			"current",
			"upcoming",
			"upcoming",
		]);
		expect(p?.nodes).toHaveLength(4);
	});

	it("cruces sin cargar de la ronda actual quedan como a confirmar (match null)", () => {
		const ms = [...octavos(), m(2, "h0", "h1")];
		const p = playoffProgress(buildBracket(ms));
		expect(p?.current.stage).toBe("cuartos");
		expect(p?.nodes.filter((x) => x.match === null)).toHaveLength(3);
	});

	it("todo lo cargado jugado y la ronda siguiente sin cargar: queda la ultima ronda con partidos", () => {
		const p = playoffProgress(buildBracket(octavos()));
		expect(p?.current.stage).toBe("octavos");
	});

	it("final jugada: null (ya no hay playoffs en curso)", () => {
		const ms = [
			...octavos(),
			m(2, "h0", "h1", [1, 0]),
			m(3, "h0", "h2", [1, 0]),
			m(4, "h0", "h4", [2, 1]),
		];
		expect(playoffProgress(buildBracket(ms))).toBeNull();
	});

	it("final programada: sigue en curso con la final como ronda actual", () => {
		const ms = [
			...octavos(),
			m(2, "h0", "h1", [1, 0]),
			m(3, "h0", "h2", [1, 0]),
			m(4, "h0", "h4"),
		];
		const p = playoffProgress(buildBracket(ms));
		expect(p?.current.stage).toBe("final");
		expect(p?.nodes).toHaveLength(1);
	});
});
