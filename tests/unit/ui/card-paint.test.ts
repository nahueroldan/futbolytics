import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, parseHex } from "@/lib/contrast";
import { getTeamColors } from "@/lib/teams";
import {
	BOXES,
	CARD_ANGLE,
	cardPaint,
	colorAt,
	gradientT,
	liftDark,
	pctToContrast,
	worstUnderText,
} from "@/lib/ui/card-paint";
import { AA, DARK_TEXT, LIGHT_TEXT, NEUTRAL_COLOR } from "@/lib/ui/match-card";

const slugs = readdirSync("public/crests")
	.filter((f) => f.endsWith(".webp"))
	.map((f) => f.replace(".webp", ""));

describe("gradientT", () => {
	it("a 90 grados es horizontal: 0 a la izquierda, 1 a la derecha", () => {
		const b = { w: 400, h: 100 };
		expect(gradientT(0, 50, b, 90)).toBeCloseTo(0, 5);
		expect(gradientT(400, 50, b, 90)).toBeCloseTo(1, 5);
		expect(gradientT(200, 0, b, 90)).toBeCloseTo(0.5, 5);
	});
	it("a 115 grados la esquina superior izquierda es 0 y la inferior derecha 1", () => {
		const b = { w: 343, h: 190 };
		expect(gradientT(0, 0, b, CARD_ANGLE)).toBeCloseTo(0, 5);
		expect(gradientT(343, 190, b, CARD_ANGLE)).toBeCloseTo(1, 5);
	});
});

describe("colorAt / pctToContrast", () => {
	it("interpola entre paradas y respeta los extremos", () => {
		const stops = [
			{ t: 0, rgb: [0, 0, 0] as [number, number, number] },
			{ t: 1, rgb: [100, 200, 50] as [number, number, number] },
		];
		expect(colorAt(stops, -1)).toEqual([0, 0, 0]);
		expect(colorAt(stops, 2)).toEqual([100, 200, 50]);
		expect(colorAt(stops, 0.5)).toEqual([50, 100, 25]);
	});
	it("oscurece lo minimo para llegar al objetivo", () => {
		const white = parseHex(LIGHT_TEXT);
		const yellow = parseHex("#eec709");
		const p = pctToContrast(yellow, [4, 10, 24], white, 5);
		expect(p).toBeGreaterThan(40);
		expect(pctToContrast(parseHex("#07458c"), [4, 10, 24], white, 5)).toBe(0);
	});
	it("negro puro se aclara a un gris para que el escudo se distinga", () => {
		expect(liftDark("#000000")).not.toBe("#000000");
		expect(liftDark("#e40c19")).toBe("#e40c19");
	});
});

describe("cardPaint: AA en el peor punto bajo el texto, casos reales", () => {
	const cases = [
		"boca-juniors",
		"river-plate",
		"racing-club",
		"central-cordoba-sde",
		"instituto",
		"rosario-central",
	];
	for (const slug of cases) {
		it(`${slug}: >= 4.5 y coincide con una medicion independiente`, () => {
			const p = cardPaint(getTeamColors(slug).colors);
			expect(p.minContrast).toBeGreaterThanOrEqual(AA);
			expect([LIGHT_TEXT, DARK_TEXT]).toContain(p.color);
			// Medicion independiente: el color en la esquina del tramo del texto mas desfavorable.
			const side = parseHex(p.textSide);
			expect(contrastRatio(parseHex(p.color), side)).toBeGreaterThanOrEqual(AA);
		});
	}
	it("Boca (azul oscuro): texto blanco sin tocar el azul del escudo", () => {
		const p = cardPaint(getTeamColors("boca-juniors").colors);
		expect(p.mode).toBe("light");
		expect(p.textSide).toBe("#07458c");
		expect(p.color).toBe(LIGHT_TEXT);
	});
	it("River (rojo): texto blanco con el rojo apenas oscurecido en el lado del texto", () => {
		const p = cardPaint(getTeamColors("river-plate").colors);
		expect(p.mode).toBe("light");
		expect(p.vivid).toBe("#e3221c");
		expect(p.textSide).not.toBe(p.vivid);
	});
	it("Racing (celeste): el lado del texto se oscurece, el del escudo queda vivo", () => {
		const p = cardPaint(getTeamColors("racing-club").colors);
		expect(p.vivid).toBe("#0ca5e2");
		expect(
			contrastRatio(parseHex(LIGHT_TEXT), parseHex(p.textSide)),
		).toBeGreaterThanOrEqual(AA);
		expect(p.background).toContain("linear-gradient(115deg");
	});
	it("Central Cordoba (negro y blanco): el escudo queda sobre un gris, no sobre negro", () => {
		const p = cardPaint(getTeamColors("central-cordoba-sde").colors);
		expect(p.textSide).toBe("#000000");
		expect(p.vivid).not.toBe("#000000");
		expect(p.edge).toBe("light");
	});
	it("Instituto (rojo): texto blanco, contorno claro", () => {
		const p = cardPaint(getTeamColors("instituto").colors);
		expect(p.color).toBe(LIGHT_TEXT);
		expect(p.edge).toBe("light");
	});
	it("Rosario Central (azul y amarillo): extremo del texto azul, sin pasar por amarillo", () => {
		const p = cardPaint(getTeamColors("rosario-central").colors);
		expect(p.textSide).toBe("#0b5084");
		expect(p.vivid).toBe("#0b5084");
	});
	it("un color claro (amarillo, celeste) usa texto oscuro sin forzar un oscurecimiento", () => {
		const a = cardPaint(["#eec709", "#048a40"]);
		expect(a.mode).toBe("dark");
		expect(a.color).toBe(DARK_TEXT);
		expect(a.minContrast).toBeGreaterThanOrEqual(AA);
		expect(cardPaint(["#61bbf0", "#c2a261"]).mode).toBe("dark");
	});
	it("sin colores: neutro y legible", () => {
		const p = cardPaint(null);
		expect(p.minContrast).toBeGreaterThanOrEqual(AA);
		expect(p.textSide.toLowerCase()).toBe(NEUTRAL_COLOR);
	});
	it("todos los escudos: AA en todos los tamanos de tarjeta, con el texto elegido", () => {
		expect(slugs.length).toBeGreaterThanOrEqual(30);
		for (const slug of slugs) {
			const p = cardPaint(getTeamColors(slug).colors);
			expect(p.minContrast, slug).toBeGreaterThanOrEqual(AA);
			// Recalculo por separado con las paradas del CSS generado.
			const m =
				/linear-gradient\(115deg, (#[0-9a-f]{6}) 0%, (#[0-9a-f]{6}) (\d+)%, (#[0-9a-f]{6}) 100%\)/.exec(
					p.background,
				);
			const stops = m
				? [
						{ t: 0, rgb: parseHex(m[1]) },
						{ t: Number(m[3]) / 100, rgb: parseHex(m[2]) },
						{ t: 1, rgb: parseHex(m[4]) },
					]
				: [{ t: 0, rgb: parseHex(p.background) }];
			expect(
				worstUnderText(stops, parseHex(p.color), BOXES),
				slug,
			).toBeGreaterThanOrEqual(AA);
		}
	});
});
