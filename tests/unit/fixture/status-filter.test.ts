import { describe, expect, it } from "vitest";
import type { MatchStatus } from "@/lib/analytics/matches";
import {
	countByStatus,
	filterByStatus,
	matchesStatusFilter,
} from "@/lib/fixture/status-filter";

const mk = (id: string, status: MatchStatus) => ({ id, status });
const MATCHES = [
	mk("a", "finished"),
	mk("b", "scheduled"),
	mk("c", "live"),
	mk("d", "postponed"),
	mk("e", "cancelled"),
	mk("f", "finished"),
];

describe("matchesStatusFilter", () => {
	it("all deja pasar todo", () => {
		expect(MATCHES.every((m) => matchesStatusFilter(m.status, "all"))).toBe(
			true,
		);
	});
	it("finished solo los terminados", () => {
		expect(filterByStatus(MATCHES, "finished").map((m) => m.id)).toEqual([
			"a",
			"f",
		]);
	});
	it("upcoming: programados, en juego y postergados; no suspendidos", () => {
		expect(filterByStatus(MATCHES, "upcoming").map((m) => m.id)).toEqual([
			"b",
			"c",
			"d",
		]);
	});
});

describe("countByStatus", () => {
	it("cuenta por filtro", () => {
		expect(countByStatus(MATCHES)).toEqual({
			all: 6,
			upcoming: 3,
			finished: 2,
		});
	});
	it("lista vacia", () => {
		expect(countByStatus([])).toEqual({ all: 0, upcoming: 0, finished: 0 });
	});
});
