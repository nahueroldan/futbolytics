import { describe, expect, it } from "vitest";
import { contrastRatio, mix, parseHex } from "@/lib/contrast";
import { getTeamColors } from "@/lib/teams";
import {
	AA,
	buildHalfBackground,
	DARK_TEXT,
	halfStyle,
	LIGHT_TEXT,
	NEUTRAL_COLOR,
	normalizeColors,
	sampleHalf,
} from "@/lib/ui/match-card";

describe("buildHalfBackground", () => {
	it("1 color: plano", () => {
		expect(buildHalfBackground(["#112233"])).toBe("#112233");
	});
	it("2 y 3 colores: linear-gradient en el orden dado", () => {
		expect(buildHalfBackground(["#07458c", "#f9b919"])).toBe(
			"linear-gradient(135deg, #07458c, #f9b919)",
		);
		expect(buildHalfBackground(["#111111", "#222222", "#333333"], 90)).toBe(
			"linear-gradient(90deg, #111111, #222222, #333333)",
		);
	});
	it("sin colores o invalidos: neutro", () => {
		expect(buildHalfBackground([])).toBe(NEUTRAL_COLOR);
		expect(normalizeColors(["rojo", "#12"])).toEqual([NEUTRAL_COLOR]);
		expect(
			normalizeColors(["#111111", "#222222", "#333333", "#444444"]),
		).toHaveLength(3);
	});
});

describe("halfStyle: AA garantizado con casos reales", () => {
	const cases = [
		"boca-juniors",
		"river-plate",
		"racing-club",
		"central-cordoba-sde",
	];
	for (const slug of cases) {
		it(`${slug}: peor contraste >= 4.5`, () => {
			const colors = getTeamColors(slug).colors;
			const h = halfStyle(colors);
			expect(h.minContrast).toBeGreaterThanOrEqual(AA);
			expect([LIGHT_TEXT, DARK_TEXT]).toContain(h.color);
		});
	}
	it("azul->amarillo: sin placa o con placa, siempre legible", () => {
		const h = halfStyle(["#07458c", "#f9b919"]);
		expect(h.minContrast).toBeGreaterThanOrEqual(AA);
	});
	it("rojo->blanco y negro->blanco necesitan placa (tramo blanco)", () => {
		expect(halfStyle(["#e40c19", "#ffffff"]).plate).not.toBeNull();
		expect(halfStyle(["#000000", "#ffffff"]).plate).not.toBeNull();
	});
	it("color plano oscuro: texto claro sin placa; claro: texto oscuro sin placa", () => {
		const d = halfStyle(["#07458c"]);
		expect(d.color).toBe(LIGHT_TEXT);
		expect(d.plate).toBeNull();
		const l = halfStyle(["#f9e04b"]);
		expect(l.color).toBe(DARK_TEXT);
		expect(l.plate).toBeNull();
	});
	it("celeste->blanco queda legible", () => {
		expect(
			halfStyle(["#58c6e8", "#ffffff"]).minContrast,
		).toBeGreaterThanOrEqual(AA);
	});
	it("todos los equipos de colors.json cumplen AA", () => {
		const slugs = [
			"aldosivi",
			"banfield",
			"belgrano",
			"talleres-cordoba",
			"independiente-rivadavia",
		];
		for (const s of slugs) {
			expect(
				halfStyle(getTeamColors(s).colors).minContrast,
			).toBeGreaterThanOrEqual(AA);
		}
	});
});

describe("sampleHalf", () => {
	it("extremos igual a los colores de entrada", () => {
		const s = sampleHalf(["#000000", "#ffffff"], 4);
		expect(s[0]).toEqual(parseHex("#000000"));
		expect(s.at(-1)).toEqual(parseHex("#ffffff"));
		expect(contrastRatio(s[0], s[s.length - 1])).toBeGreaterThan(20);
	});
});

describe("colores fijos de la tarjeta (AA)", () => {
	it("chip central: blanco sobre rgb(6 20 13 / .82) incluso sobre blanco", () => {
		const chip = mix([6, 20, 13], 82, [255, 255, 255]);
		expect(contrastRatio(parseHex("#ffffff"), chip)).toBeGreaterThanOrEqual(AA);
	});
	it("etiqueta de fase: #1a1200 sobre dorado", () => {
		expect(
			contrastRatio(parseHex("#1a1200"), parseHex("#f6b93b")),
		).toBeGreaterThanOrEqual(AA);
	});
	it("marca de favorito: #5c3700 sobre #fbeccb", () => {
		expect(
			contrastRatio(parseHex("#5c3700"), parseHex("#fbeccb")),
		).toBeGreaterThanOrEqual(AA);
	});
});
