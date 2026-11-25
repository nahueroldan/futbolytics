import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, evaluate, parseHex, readThemes } from "@/lib/contrast";

const css = readFileSync("app/globals.css", "utf8");
const themes = readThemes(css);

describe("contrastRatio", () => {
	it("blanco sobre negro es 21", () => {
		expect(contrastRatio(parseHex("#ffffff"), parseHex("#000000"))).toBeCloseTo(
			21,
			1,
		);
	});
	it("mismo color es 1", () => {
		expect(contrastRatio(parseHex("#336699"), parseHex("#336699"))).toBeCloseTo(
			1,
			5,
		);
	});
});

describe("tokens de globals.css", () => {
	it("el oscuro por preferencia del sistema y el forzado son identicos", () => {
		expect(themes.darkMedia).toEqual(themes.dark);
	});
	it("todos los pares cumplen WCAG AA en claro", () => {
		const bad = evaluate("light", themes.light).filter((r) => !r.ok);
		expect(bad).toEqual([]);
	});
	it("todos los pares cumplen WCAG AA en oscuro", () => {
		const bad = evaluate("dark", themes.dark).filter((r) => !r.ok);
		expect(bad).toEqual([]);
	});
});
