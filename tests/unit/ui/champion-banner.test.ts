import { describe, expect, it } from "vitest";
import type { StandingRow } from "@/lib/data/types";
import colors from "@/lib/teams/colors.json";
import {
	BAND_ALPHA,
	bannerStyle,
	confetti,
	marginOverSecond,
	mulberry32,
} from "@/lib/ui/champion-banner";
import { AA, DARK_TEXT, LIGHT_TEXT } from "@/lib/ui/match-card";

function row(slug: string, points: number, position = 1): StandingRow {
	return {
		position,
		team: { id: slug, name: slug.toUpperCase(), slug, shortCode: null },
		points,
		played: 32,
		won: 0,
		drawn: 0,
		lost: 0,
		goalsFor: 0,
		goalsAgainst: 0,
		goalDifference: 0,
		group: null,
		form: [],
		tieUnresolved: false,
	};
}

describe("marginOverSecond", () => {
	it("diferencia con el segundo y su equipo", () => {
		const m = marginOverSecond(
			[row("a", 63), row("b", 62, 2), row("c", 60, 3)],
			"a",
		);
		expect(m?.diff).toBe(1);
		expect(m?.rival.slug).toBe("b");
	});
	it("no depende del orden de las filas", () => {
		const m = marginOverSecond(
			[row("c", 60, 3), row("b", 58, 2), row("a", 63)],
			"a",
		);
		expect(m?.diff).toBe(3);
		expect(m?.rival.slug).toBe("c");
	});
	it("empate en el segundo puesto: el primero de la lista", () => {
		const m = marginOverSecond(
			[row("a", 70), row("b", 65, 2), row("c", 65, 2)],
			"a",
		);
		expect(m?.rival.slug).toBe("b");
		expect(m?.diff).toBe(5);
	});
	it("sin campeon en la tabla o sin rivales: null", () => {
		expect(marginOverSecond([row("a", 10)], "x")).toBeNull();
		expect(marginOverSecond([row("a", 10)], "a")).toBeNull();
		expect(marginOverSecond([], "a")).toBeNull();
	});
});

describe("confetti", () => {
	it("mismo resultado en cada llamada (semilla fija)", () => {
		expect(confetti()).toEqual(confetti());
		expect(confetti(26, 2026)).toEqual(confetti());
	});
	it("otra semilla da otra distribucion", () => {
		expect(confetti(26, 1)).not.toEqual(confetti(26, 2));
	});
	it("entre 20 y 30 particulas dentro de rangos y fuera de la zona del escudo", () => {
		const ps = confetti();
		expect(ps.length).toBeGreaterThanOrEqual(20);
		expect(ps.length).toBeLessThanOrEqual(30);
		for (const p of ps) {
			expect(p.x).toBeGreaterThanOrEqual(0);
			expect(p.x).toBeLessThanOrEqual(100);
			expect(p.y).toBeGreaterThanOrEqual(0);
			expect(p.y).toBeLessThanOrEqual(100);
			expect(p.size).toBeGreaterThan(0);
			expect(p.dur).toBeGreaterThan(0);
			expect(p.delay).toBeLessThanOrEqual(0);
			expect(p.opacity).toBeGreaterThan(0);
			expect(p.opacity).toBeLessThanOrEqual(1);
			const behindCrest = p.x > 34 && p.x < 66 && p.y > 14 && p.y < 66;
			expect(behindCrest).toBe(false);
		}
		expect(new Set(ps.map((p) => p.kind))).toEqual(new Set(["star", "rect"]));
	});
	it("mulberry32 es reproducible y esta en [0, 1)", () => {
		const a = mulberry32(7);
		const b = mulberry32(7);
		for (let i = 0; i < 50; i++) {
			const v = a();
			expect(v).toBe(b());
			expect(v).toBeGreaterThanOrEqual(0);
			expect(v).toBeLessThan(1);
		}
	});
});

describe("bannerStyle: seleccion de texto y AA", () => {
	it("oscuro: texto claro sin placa; claro: texto oscuro sin placa", () => {
		const d = bannerStyle(["#0a2a5c"]);
		expect(d.color).toBe(LIGHT_TEXT);
		expect(d.plate).toBeNull();
		const l = bannerStyle(["#f9e04b"]);
		expect(l.color).toBe(DARK_TEXT);
		expect(l.plate).toBeNull();
	});
	it("tramo blanco con rojo o negro: placa oscura con texto claro", () => {
		const s = bannerStyle(["#e40c19", "#ffffff"]);
		expect(s.plate).not.toBeNull();
		expect(s.color).toBe(LIGHT_TEXT);
	});
	it("fondo diagonal a 135 grados y degradado sutil con un solo color", () => {
		expect(bannerStyle(["#07458c", "#f9b919"]).background).toBe(
			"linear-gradient(135deg, #07458c, #f9b919)",
		);
		expect(bannerStyle(["#07458c"]).background).toMatch(
			/^linear-gradient\(135deg, /,
		);
	});
	it("sin colores: neutro legible", () => {
		expect(bannerStyle(null).minContrast).toBeGreaterThanOrEqual(AA);
	});
	it("las bandas claras no pasan del 8%", () => {
		expect(BAND_ALPHA).toBeLessThanOrEqual(0.08);
	});
	it("los 30 equipos de colors.json cumplen AA (con bandas)", () => {
		const slugs = Object.keys(colors);
		expect(slugs.length).toBeGreaterThanOrEqual(30);
		for (const slug of slugs) {
			const c = (colors as Record<string, { colors: string[] }>)[slug].colors;
			expect(bannerStyle(c).minContrast, slug).toBeGreaterThanOrEqual(AA);
		}
	});
});
