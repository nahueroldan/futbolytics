import { describe, expect, it } from "vitest";
import type { MatchEvent } from "@/lib/data/types";
import {
	detailRows,
	detailState,
	minuteLabel,
	winnerSide,
} from "@/lib/ui/result-card";

const ev = (over: Partial<MatchEvent> = {}): MatchEvent => ({
	id: "e",
	fixtureId: "f",
	teamId: "h",
	type: "goal",
	minute: 10,
	minuteExtra: null,
	playerName: "X",
	jersey: 9,
	...over,
});

describe("result-card", () => {
	it("minuteLabel", () => {
		expect(minuteLabel({ minute: 18, minuteExtra: null })).toBe("18'");
		expect(minuteLabel({ minute: 45, minuteExtra: 2 })).toBe("45+2'");
	});

	it("winnerSide", () => {
		expect(winnerSide({ homeScore: 2, awayScore: 0 })).toBe("home");
		expect(winnerSide({ homeScore: 0, awayScore: 1 })).toBe("away");
		expect(winnerSide({ homeScore: 1, awayScore: 1 })).toBeNull();
		expect(winnerSide({ homeScore: null, awayScore: null })).toBeNull();
	});

	it("winnerSide: el empate lo define la tanda de penales, si esta guardada", () => {
		const base = { homeScore: 2, awayScore: 2 };
		expect(winnerSide({ ...base, homePenalties: 4, awayPenalties: 3 })).toBe(
			"home",
		);
		expect(winnerSide({ ...base, homePenalties: 2, awayPenalties: 3 })).toBe(
			"away",
		);
		expect(
			winnerSide({ ...base, homePenalties: null, awayPenalties: null }),
		).toBeNull();
	});

	it("detailState: eventos, sin goles (0-0) y sin detalle (hay goles sin eventos)", () => {
		expect(detailState({ homeScore: 2, awayScore: 0 }, [ev()])).toBe("events");
		expect(detailState({ homeScore: 0, awayScore: 0 }, [])).toBe("noGoals");
		expect(detailState({ homeScore: 0, awayScore: 0 }, undefined)).toBe(
			"noGoals",
		);
		expect(detailState({ homeScore: 2, awayScore: 0 }, undefined)).toBe(
			"unavailable",
		);
		// 0-0 con tarjetas: se muestran las tarjetas.
		expect(
			detailState({ homeScore: 0, awayScore: 0 }, [
				ev({ type: "yellow_card" }),
			]),
		).toBe("events");
	});

	it("detailRows espeja por equipo", () => {
		const rows = detailRows({ homeId: "h" }, [
			ev({ teamId: "h" }),
			ev({ teamId: "a" }),
		]);
		expect(rows.map((r) => r.side)).toEqual(["home", "away"]);
	});
});
