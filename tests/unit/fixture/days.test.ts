import { describe, expect, it } from "vitest";
import {
	adjacentDays,
	argentinaDayKey,
	isDayKey,
	resolveToday,
} from "@/lib/fixture/days";

const DAYS = ["2026-11-20", "2026-11-22", "2026-11-25", "2026-11-29"];

describe("isDayKey", () => {
	it("acepta fechas calendario validas", () => {
		expect(isDayKey("2026-11-25")).toBe(true);
		expect(isDayKey("2028-02-29")).toBe(true);
	});
	it("rechaza formatos y fechas imposibles", () => {
		for (const s of [
			"",
			"hoy",
			"2026-13-01",
			"2026-02-30",
			"2027-02-29",
			"2026-1-5",
			"2026-11-25x",
		]) {
			expect(isDayKey(s)).toBe(false);
		}
	});
});

describe("argentinaDayKey", () => {
	it("usa la fecha de Argentina (UTC-3), no la UTC", () => {
		expect(argentinaDayKey(new Date("2026-11-26T01:30:00Z"))).toBe(
			"2026-11-25",
		);
		expect(argentinaDayKey(new Date("2026-11-26T03:00:00Z"))).toBe(
			"2026-11-26",
		);
	});
});

describe("adjacentDays", () => {
	it("salta al dia anterior y siguiente CON partidos", () => {
		expect(adjacentDays(DAYS, "2026-11-22")).toEqual({
			prev: "2026-11-20",
			next: "2026-11-25",
		});
	});
	it("no hay anterior en el primero ni siguiente en el ultimo", () => {
		expect(adjacentDays(DAYS, "2026-11-20").prev).toBeNull();
		expect(adjacentDays(DAYS, "2026-11-29").next).toBeNull();
	});
	it("funciona con un dia que no esta en la lista", () => {
		expect(adjacentDays(DAYS, "2026-11-23")).toEqual({
			prev: "2026-11-22",
			next: "2026-11-25",
		});
	});
	it("lista vacia", () => {
		expect(adjacentDays([], "2026-11-23")).toEqual({ prev: null, next: null });
	});
});

describe("resolveToday", () => {
	it("hoy si tiene partidos", () => {
		expect(resolveToday(DAYS, "2026-11-25")).toBe("2026-11-25");
	});
	it("si hoy no tiene partidos, el proximo dia con partidos", () => {
		expect(resolveToday(DAYS, "2026-11-26")).toBe("2026-11-29");
		expect(resolveToday(DAYS, "2026-01-01")).toBe("2026-11-20");
	});
	it("si ya termino todo, el ultimo dia", () => {
		expect(resolveToday(DAYS, "2027-02-01")).toBe("2026-11-29");
	});
	it("null sin dias", () => {
		expect(resolveToday([], "2026-11-25")).toBeNull();
	});
});
