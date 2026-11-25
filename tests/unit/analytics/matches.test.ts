import { describe, expect, it } from "vitest";
import {
	headToHead,
	initialsOf,
	type MatchLite,
	outcomeFor,
	playoffStage,
	qualifiersPerZone,
	recentForm,
	teamRecord,
} from "@/lib/analytics/matches";

let n = 0;
function m(
	home: string,
	away: string,
	hs: number | null,
	as: number | null,
	day: number,
	status: MatchLite["status"] = "finished",
): MatchLite {
	n += 1;
	return {
		id: `m${n}`,
		date: `2026-03-${String(day).padStart(2, "0")}T20:00:00.000Z`,
		status,
		homeId: home,
		awayId: away,
		homeScore: hs,
		awayScore: as,
	};
}

const matches = [
	m("A", "B", 2, 1, 1),
	m("C", "A", 0, 0, 2),
	m("B", "A", 3, 1, 3),
	m("A", "D", 1, 0, 4),
	m("A", "C", null, null, 5, "scheduled"),
	m("D", "A", 2, 2, 6),
];

describe("outcomeFor", () => {
	it("resuelve local y visitante", () => {
		expect(outcomeFor(matches[0], "A")).toBe("W");
		expect(outcomeFor(matches[0], "B")).toBe("L");
		expect(outcomeFor(matches[1], "A")).toBe("D");
		expect(outcomeFor(matches[2], "A")).toBe("L");
	});
	it("devuelve null si no se jugo o el equipo no participo", () => {
		expect(outcomeFor(matches[4], "A")).toBeNull();
		expect(outcomeFor(matches[0], "Z")).toBeNull();
	});
});

describe("recentForm", () => {
	it("toma los ultimos n jugados en orden cronologico", () => {
		expect(recentForm(matches, "A", 3)).toEqual(["L", "W", "D"]);
		expect(recentForm(matches, "A", 10)).toEqual(["W", "D", "L", "W", "D"]);
	});
	it("ignora partidos sin jugar y desordenados", () => {
		expect(recentForm([...matches].reverse(), "A", 2)).toEqual(["W", "D"]);
	});
});

describe("teamRecord", () => {
	it("suma 3/1/0 y goles", () => {
		const r = teamRecord(matches, "A");
		expect(r).toEqual({
			played: 5,
			won: 2,
			drawn: 2,
			lost: 1,
			goalsFor: 6,
			goalsAgainst: 6,
			points: 8,
		});
	});
	it("separa local y visitante", () => {
		expect(teamRecord(matches, "A", { venue: "home" })).toMatchObject({
			played: 2,
			won: 2,
			points: 6,
		});
		expect(teamRecord(matches, "A", { venue: "away" })).toMatchObject({
			played: 3,
			won: 0,
			drawn: 2,
			lost: 1,
			points: 2,
		});
	});
	it("limita a los ultimos n", () => {
		expect(teamRecord(matches, "A", { last: 2 })).toMatchObject({
			played: 2,
			points: 4,
		});
	});
	it("equipo sin partidos da ceros", () => {
		expect(teamRecord(matches, "Z").played).toBe(0);
	});
});

describe("headToHead", () => {
	it("calcula balance y goles sin importar la localia", () => {
		const h = headToHead(matches, "A", "B");
		expect(h).toMatchObject({
			played: 2,
			winsA: 1,
			winsB: 1,
			draws: 0,
			goalsA: 3,
			goalsB: 4,
		});
		expect(h.matches.map((x) => x.date)).toEqual([
			matches[2].date,
			matches[0].date,
		]);
	});
	it("cuenta empates y excluye partidos sin jugar", () => {
		const h = headToHead(matches, "A", "C");
		expect(h).toMatchObject({ played: 1, draws: 1, winsA: 0, winsB: 0 });
	});
	it("sin enfrentamientos devuelve ceros", () => {
		expect(headToHead(matches, "B", "D").played).toBe(0);
	});
});

describe("playoffStage", () => {
	it("rotula por fecha derivada", () => {
		expect([1, 2, 3, 4].map(playoffStage)).toEqual([
			"octavos",
			"cuartos",
			"semifinal",
			"final",
		]);
		expect(playoffStage(5)).toBeNull();
		expect(playoffStage(0)).toBeNull();
	});
});

describe("qualifiersPerZone", () => {
	it("deriva 8 por zona de 16 equipos", () => {
		expect(qualifiersPerZone(16)).toBe(8);
	});
	it("devuelve null sin datos", () => {
		expect(qualifiersPerZone(0)).toBeNull();
		expect(qualifiersPerZone(Number.NaN)).toBeNull();
	});
});

describe("initialsOf", () => {
	it("usa el codigo corto si existe", () => {
		expect(initialsOf("Boca Juniors", "boc")).toBe("BOC");
	});
	it("arma iniciales sin parentesis ni conectores cortos", () => {
		expect(initialsOf("Defensa y Justicia")).toBe("DJ");
		expect(initialsOf("Belgrano (Córdoba)")).toBe("B");
	});
});
