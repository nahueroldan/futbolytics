import { describe, expect, it } from "vitest";
import type { MatchLite } from "@/lib/analytics/matches";
import {
	computeTeamStats,
	METRIC_BETTER,
	rankTeams,
} from "@/lib/analytics/team-stats";

let n = 0;
function m(
	home: string,
	away: string,
	hs: number | null,
	as: number | null,
	status: MatchLite["status"] = "finished",
): MatchLite {
	n += 1;
	return {
		id: `m${n}`,
		date: "2026-03-01T20:00:00.000Z",
		status,
		homeId: home,
		awayId: away,
		homeScore: hs,
		awayScore: as,
	};
}

const MATCHES = [
	m("A", "B", 2, 0),
	m("B", "A", 1, 1),
	m("A", "C", 0, 3),
	m("C", "B", 0, 0),
	m("A", "B", null, null, "scheduled"),
];

describe("computeTeamStats", () => {
	const rows = computeTeamStats(MATCHES, ["A", "B", "C", "D"]);
	const by = (id: string) => rows.find((r) => r.teamId === id);

	it("suma goles, valla invicta y partidos sin ganar de A", () => {
		const a = by("A");
		expect(a).toMatchObject({
			played: 3,
			goalsFor: 3,
			goalsAgainst: 4,
			goalDifference: -1,
			cleanSheets: 1,
			winless: 2,
			homePlayed: 2,
			awayPlayed: 1,
			homePoints: 3,
			awayPoints: 1,
		});
		expect(a?.gfPerGame).toBeCloseTo(1);
		expect(a?.gaPerGame).toBeCloseTo(4 / 3);
		expect(a?.homePpg).toBeCloseTo(1.5);
		expect(a?.awayPpg).toBeCloseTo(1);
	});

	it("ignora partidos sin terminar y deja en null a quien no jugo", () => {
		expect(by("D")).toMatchObject({
			played: 0,
			gfPerGame: null,
			homePpg: null,
			awayPpg: null,
		});
		expect(by("B")?.played).toBe(3);
	});

	it("C: dos vallas invictas, empate de local y victoria de visitante", () => {
		const c = by("C");
		expect(c).toMatchObject({
			played: 2,
			cleanSheets: 2,
			winless: 1,
			homePlayed: 1,
			awayPlayed: 1,
			homePoints: 1,
			awayPoints: 3,
		});
	});
});

describe("rankTeams", () => {
	const rows = computeTeamStats(MATCHES, ["A", "B", "C", "D"]);

	it("mayor es mejor en goles a favor; sin dato al final", () => {
		const r = rankTeams(rows, "gfPerGame");
		expect(r.map((x) => x.row.teamId)).toEqual(["C", "A", "B", "D"]);
		expect(r.map((x) => x.rank)).toEqual([1, 2, 3, null]);
	});

	it("menor es mejor en goles en contra", () => {
		expect(METRIC_BETTER.gaPerGame).toBe("low");
		const r = rankTeams(rows, "gaPerGame");
		expect(r[0].row.teamId).toBe("C");
		expect(r.at(-1)?.row.teamId).toBe("D");
	});

	it("empates comparten puesto", () => {
		const r = rankTeams(
			computeTeamStats(
				[m("A", "B", 1, 0), m("C", "D", 1, 0)],
				["A", "B", "C", "D"],
			),
			"cleanSheets",
		);
		expect(r.map((x) => x.rank)).toEqual([1, 1, 3, 3]);
	});
});
