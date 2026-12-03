import { describe, expect, it } from "vitest";
import {
	gridColumns,
	NEUTRAL_COLOR,
	normalizeColors,
	stripParts,
} from "@/lib/ui/match-card";

describe("normalizeColors", () => {
	it("sin colores o invalidos: neutro", () => {
		expect(normalizeColors([])).toEqual([NEUTRAL_COLOR]);
		expect(normalizeColors(["rojo", "#12"])).toEqual([NEUTRAL_COLOR]);
		expect(normalizeColors(null)).toEqual([NEUTRAL_COLOR]);
	});
	it("hasta 3 colores validos", () => {
		expect(
			normalizeColors(["#111111", "#222222", "#333333", "#444444"]),
		).toHaveLength(3);
	});
});

describe("stripParts (placa inferior)", () => {
	it("compone dia con mayuscula, hora y fase", () => {
		expect(
			stripParts({ day: "dom, 29 nov", time: "21:00", tag: "Octavos" }),
		).toEqual({ day: "Dom, 29 nov", time: "21:00", tag: "Octavos" });
	});
	it("la hora es obligatoria: sin dato valido queda --:--", () => {
		expect(stripParts({ day: "sáb", time: "", tag: "Fecha 3" }).time).toBe(
			"--:--",
		);
		expect(stripParts({ day: "sáb", time: "tarde", tag: "x" }).time).toBe(
			"--:--",
		);
	});
	it("recorta espacios", () => {
		const s = stripParts({ day: "  vie ", time: " 9:30 ", tag: " Cuartos " });
		expect(s).toEqual({ day: "Vie", time: "9:30", tag: "Cuartos" });
	});
});

describe("gridColumns", () => {
	it("1 columna con una tarjeta; 2 con 2 o 4; 3 con las demas", () => {
		expect(gridColumns(0)).toBe(1);
		expect(gridColumns(1)).toBe(1);
		expect(gridColumns(2)).toBe(2);
		expect(gridColumns(3)).toBe(3);
		expect(gridColumns(4)).toBe(2);
		expect(gridColumns(6)).toBe(3);
		expect(gridColumns(5, 2)).toBe(2);
	});
});
