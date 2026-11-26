import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, mix, parseHex } from "@/lib/contrast";
import { getTeamColors } from "@/lib/teams";
import {
	AA,
	buildHalfBackground,
	DARK_TEXT,
	gridColumns,
	halfStyle,
	LIGHT_TEXT,
	leaderStops,
	leaderStyle,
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

describe("tarjeta de lider: mismo gradiente que el versus", () => {
	it("2 o 3 colores: mismas paradas que la mitad del versus", () => {
		expect(leaderStops(["#07458c", "#f9b919"])).toEqual(["#07458c", "#f9b919"]);
		expect(leaderStops(["#111111", "#222222", "#333333"])).toHaveLength(3);
		expect(leaderStyle(["#07458c", "#f9b919"]).background).toBe(
			"linear-gradient(160deg, #07458c, #f9b919)",
		);
	});
	it("1 color: degradado sutil de 3 paradas (mas claro, base, mas oscuro)", () => {
		const stops = leaderStops(["#07458c"]);
		expect(stops).toHaveLength(3);
		expect(stops[1]).toBe("#07458c");
		expect(
			contrastRatio(parseHex(stops[0]), parseHex(stops[2])),
		).toBeGreaterThan(1);
		expect(leaderStyle(["#07458c"]).background).toContain("linear-gradient");
	});
	it("sin colores: fondo neutro", () => {
		expect(leaderStops(null)[1]).toBe(NEUTRAL_COLOR);
		expect(leaderStops([])[1]).toBe(NEUTRAL_COLOR);
		expect(leaderStyle(undefined).minContrast).toBeGreaterThanOrEqual(AA);
	});
	it("texto AA para todos los escudos, con placa si hace falta", () => {
		const slugs = readdirSync("public/crests")
			.filter((f) => f.endsWith(".webp"))
			.map((f) => f.replace(".webp", ""));
		expect(slugs.length).toBeGreaterThanOrEqual(30);
		for (const slug of slugs) {
			const s = leaderStyle(getTeamColors(slug).colors);
			expect(s.minContrast, slug).toBeGreaterThanOrEqual(AA);
			expect([LIGHT_TEXT, DARK_TEXT]).toContain(s.color);
			if (s.plate) expect(s.color).toBe(LIGHT_TEXT);
		}
	});
	it("equipos de colores claros (River, Racing) quedan legibles", () => {
		for (const slug of ["river-plate", "racing-club", "boca-juniors"]) {
			expect(
				leaderStyle(getTeamColors(slug).colors).minContrast,
			).toBeGreaterThanOrEqual(AA);
		}
	});
});

describe("gridColumns", () => {
	it("2 o 4 tarjetas en 3 columnas usan 2", () => {
		expect(gridColumns(4, 3)).toBe(2);
		expect(gridColumns(2, 3)).toBe(2);
	});
	it("1 tarjeta: 1 columna; 3, 5 y 6: 3; con max 2 siempre 2", () => {
		expect(gridColumns(1, 3)).toBe(1);
		expect(gridColumns(0, 3)).toBe(1);
		expect(gridColumns(3, 3)).toBe(3);
		expect(gridColumns(5, 3)).toBe(3);
		expect(gridColumns(6, 3)).toBe(3);
		expect(gridColumns(5, 2)).toBe(2);
	});
});
