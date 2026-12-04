import { describe, expect, it } from "vitest";
import {
	evaluateFreshness,
	parseThreshold,
} from "../../../scripts/ops/sync-watchdog";

const now = new Date("2026-12-04T12:00:00Z");

describe("evaluateFreshness", () => {
	it("fresco: 1 h con umbral de 6 h", () => {
		const r = evaluateFreshness(new Date("2026-12-04T11:00:00Z"), now, 6);
		expect(r).toEqual({
			state: "fresh",
			ageHours: 1,
			lastIso: "2026-12-04T11:00:00.000Z",
		});
	});

	it("viejo: 7,5 h con umbral de 6 h", () => {
		const r = evaluateFreshness(new Date("2026-12-04T04:30:00Z"), now, 6);
		expect(r.state).toBe("stale");
		expect(r.ageHours).toBe(7.5);
	});

	it("sin datos (null/undefined)", () => {
		expect(evaluateFreshness(null, now, 6)).toEqual({
			state: "no_data",
			ageHours: null,
			lastIso: null,
		});
		expect(evaluateFreshness(undefined, now, 6).state).toBe("no_data");
	});

	it("borde exacto: edad == umbral cuenta como viejo; un ms menos es fresco", () => {
		expect(
			evaluateFreshness(new Date("2026-12-04T06:00:00Z"), now, 6).state,
		).toBe("stale");
		expect(
			evaluateFreshness(new Date("2026-12-04T06:00:00.001Z"), now, 6).state,
		).toBe("fresh");
	});

	it("umbral 0: siempre viejo (sirve para probar el flujo)", () => {
		expect(evaluateFreshness(now, now, 0).state).toBe("stale");
	});

	it("zona horaria: el mismo instante con offset da el mismo resultado", () => {
		const utc = evaluateFreshness("2026-12-04T04:30:00Z", now, 6);
		const ar = evaluateFreshness("2026-12-04T01:30:00-03:00", now, 6);
		expect(ar).toEqual(utc);
		expect(ar.lastIso).toBe("2026-12-04T04:30:00.000Z");
	});

	it("umbral o fecha invalidos lanzan", () => {
		expect(() => evaluateFreshness(now, now, -1)).toThrow();
		expect(() => evaluateFreshness(now, now, Number.NaN)).toThrow();
		expect(() => evaluateFreshness("no-es-fecha", now, 6)).toThrow();
	});
});

describe("parseThreshold", () => {
	it("usa el default si esta vacio o ausente", () => {
		expect(parseThreshold(undefined, 6)).toBe(6);
		expect(parseThreshold("  ", 6)).toBe(6);
	});
	it("parsea numeros, incluido 0 y decimales", () => {
		expect(parseThreshold("0", 6)).toBe(0);
		expect(parseThreshold("2.5", 6)).toBe(2.5);
	});
	it("rechaza basura y negativos", () => {
		expect(() => parseThreshold("abc", 6)).toThrow();
		expect(() => parseThreshold("-3", 6)).toThrow();
	});
});
